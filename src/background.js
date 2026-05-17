// Gesture Tab Control - Background Script
// Handles action execution and settings management

// Default settings
const DEFAULT_SETTINGS = {
  enabled: true,
  gestures: {
    'right-down': 'closeTab',
    'down-up': 'reloadTab',
    'right': 'goBack',
    'left': 'goForward',
    'right-left': 'nextTab',
    'down-right': 'undoCloseTab'
  }
};

// Store recently closed tabs for undo
let recentlyClosedTabs = [];

// Initialize extension
async function init() {
  // Load settings from storage
  const stored = await chrome.storage.local.get('settings');

  if (!stored.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
}

// Get current settings
async function getSettings() {
  const result = await chrome.storage.local.get('settings');
  return result.settings || DEFAULT_SETTINGS;
}

// Execute action
async function executeAction(action, tabId) {
  try {
    switch (action) {
      case 'closeTab':
        if (tabId) {
          // Store for undo
          const tab = await chrome.tabs.get(tabId);
          recentlyClosedTabs.push({ tab, timestamp: Date.now() });
          // Keep only last 10
          if (recentlyClosedTabs.length > 10) recentlyClosedTabs.shift();
          await chrome.tabs.remove(tabId);
        } else {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab) {
            recentlyClosedTabs.push({ tab, timestamp: Date.now() });
            if (recentlyClosedTabs.length > 10) recentlyClosedTabs.shift();
            await chrome.tabs.remove(tab.id);
          }
        }
        break;

      case 'reloadTab':
        if (tabId) {
          await chrome.tabs.reload(tabId);
        } else {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab) await chrome.tabs.reload(tab.id);
        }
        break;

      case 'goBack':
        const [tabBack] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabBack && tabBack.id) {
          await chrome.tabs.goBack(tabBack.id);
        }
        break;

      case 'goForward':
        const [tabForward] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabForward && tabForward.id) {
          await chrome.tabs.goForward(tabForward.id);
        }
        break;

      case 'nextTab':
        await switchToNextTab();
        break;

      case 'undoCloseTab':
        await undoCloseTab();
        break;
    }
  } catch (e) {
    console.error('GestureTabControl: Action failed', e);
  }
}

// Switch to next tab
async function switchToNextTab() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const activeTab = tabs.find(t => t.active);

  if (activeTab && tabs.length > 1) {
    const currentIndex = tabs.indexOf(activeTab);
    const nextIndex = (currentIndex + 1) % tabs.length;
    await chrome.tabs.highlight({ tabs: [nextIndex] });
  }
}

// Undo close tab
async function undoCloseTab() {
  if (recentlyClosedTabs.length === 0) return;

  const lastClosed = recentlyClosedTabs.pop();
  if (lastClosed && lastClosed.tab) {
    await chrome.tabs.create({
      url: lastClosed.tab.url,
      active: true
    });
  }
}

// Message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'getEnabled') {
    getSettings().then(settings => {
      sendResponse({ enabled: settings.enabled });
    });
    return true;
  }

  if (message.type === 'executeAction') {
    executeAction(message.action, sender.tab?.id);
    sendResponse({ success: true });
  }

  if (message.type === 'getSettings') {
    getSettings().then(settings => {
      sendResponse({ settings });
    });
    return true;
  }

  if (message.type === 'updateSettings') {
    chrome.storage.local.set({ settings: message.settings }).then(() => {
      sendResponse({ success: true });

      // Notify all content scripts
      chrome.tabs.query({}, tabs => {
        tabs.forEach(tab => {
          chrome.tabs.sendMessage(tab.id, {
            type: 'enabledChanged',
            enabled: message.settings.enabled
          }).catch(() => {});
        });
      });
    });
    return true;
  }
});

// Initialize
console.log('GestureTabControl: Service worker started');
init();

// Inject content script to active tab when it changes
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeInfo.tabId },
      files: ['content.js']
    });
    console.log('GestureTabControl: Injected to tab', activeInfo.tabId);
  } catch (e) {
    console.log('GestureTabControl: Injection failed', e.message || e);
  }
});

// Also inject when extension is enabled
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete') {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['content.js']
      });
    } catch (e) {}
  }
});