// Gesture Tab Control - Popup Script
// Handles settings page interactions

document.addEventListener('DOMContentLoaded', async () => {
  const enableToggle = document.getElementById('enableToggle');
  const gestureList = document.getElementById('gestureList');

  // Default gestures
  const gestures = [
    { path: '→ + ↓', action: '关闭标签页', icon: '✕' },
    { path: '↓ + ↑', action: '刷新标签页', icon: '↻' },
    { path: '→', action: '后退', icon: '←' },
    { path: '←', action: '前进', icon: '→' },
    { path: '→ + ←', action: '切换到下一个标签', icon: '⇄' },
    { path: '↓ + →', action: '恢复关闭的标签', icon: '↩' }
  ];

  // Load current settings
  async function loadSettings() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'getSettings' });
      if (response && response.settings) {
        enableToggle.checked = response.settings.enabled;
      }
    } catch (e) {
      console.error('Failed to load settings', e);
    }
  }

  // Render gesture list
  function renderGestureList() {
    gestureList.innerHTML = gestures.map(g => `
      <div class="gesture-item">
        <div class="gesture-icon">${g.icon}</div>
        <div class="gesture-info">
          <div class="gesture-path">${g.path}</div>
          <div class="gesture-action">${g.action}</div>
        </div>
      </div>
    `).join('');
  }

  // Save settings
  async function saveSettings() {
    try {
      await chrome.runtime.sendMessage({
        type: 'updateSettings',
        settings: {
          enabled: enableToggle.checked,
          gestures: {}
        }
      });
    } catch (e) {
      console.error('Failed to save settings', e);
    }
  }

  // Event listeners
  enableToggle.addEventListener('change', saveSettings);

  // Initialize
  await loadSettings();
  renderGestureList();
});