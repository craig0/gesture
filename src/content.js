// Gesture Tab Control - Content Script
// Handles gesture capture, direction extraction, and UI feedback
// Supports touchpad two-finger swipe

(function() {
  'use strict';

  // State
  let isCapturing = false;
  let points = [];
  let trailElement = null;
  let feedbackElement = null;
  let endTimer = null;
  let lastX = 0, lastY = 0;

  // Default gesture mappings
  const DEFAULT_GESTURES = {
    'right-down': 'closeTab',
    'down-up': 'reloadTab',
    'right': 'goBack',
    'left': 'goForward',
    'right-left': 'nextTab',
    'down-right': 'undoCloseTab'
  };

  // Minimum distance threshold (pixels)
  const MIN_DISTANCE = 30;

  // Gesture end timeout (ms)
  const GESTURE_END_TIMEOUT = 300;

  // Initialize
  function init() {
    console.log('GestureTabControl: Content script loaded');
    checkEnabled();
  }

  // Check if gesture is enabled
  async function checkEnabled() {
    try {
      const result = await chrome.runtime.sendMessage({ type: 'getEnabled' });
      if (result && result.enabled) {
        addListeners();
      }
    } catch (e) {
      console.log('GestureTabControl: Extension context invalid');
    }
  }

  // Add event listeners
  function addListeners() {
    document.addEventListener('wheel', onWheel, { passive: false, capture: true });
  }

  // Remove event listeners
  function removeListeners() {
    document.removeEventListener('wheel', onWheel, { passive: false, capture: true });
  }

  // Wheel event handler (touchpad two-finger swipe)
  function onWheel(e) {
    // Skip ctrlKey (system gestures like zoom)
    if (e.ctrlKey) return;

    // Skip if no movement
    if (e.deltaX === 0 && e.deltaY === 0) return;

    const dx = -(e.deltaX || 0);
    const dy = -(e.deltaY || 0);

    // Start new gesture
    if (!isCapturing) {
      isCapturing = true;
      points = [];
      lastX = e.clientX;
      lastY = e.clientY;
      createTrail();

      // Try to prevent default immediately for horizontal gestures
      if (Math.abs(dx) > Math.abs(dy)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    // Update position using delta
    lastX += dx;
    lastY += dy;

    points.push({ x: lastX, y: lastY, time: Date.now() });
    updateTrail(lastX, lastY);

    // Continue preventing if we started with horizontal
    const firstDx = points[points.length - 1].x - points[0].x;
    const firstDy = points[points.length - 1].y - points[0].y;
    if (Math.abs(firstDx) > 1) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (endTimer) {
      clearTimeout(endTimer);
    }

    endTimer = setTimeout(() => {
      if (isCapturing) {
        isCapturing = false;
        processGesture();
      }
    }, GESTURE_END_TIMEOUT);
  }

  // Create trail element
  function createTrail() {
    trailElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    trailElement.setAttribute('class', 'gesture-trail');
    trailElement.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 2147483647;
    `;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'gesture-path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'rgba(66, 133, 244, 0.6)');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');

    trailElement.appendChild(path);
    document.body.appendChild(trailElement);
  }

  // Update trail
  function updateTrail(x, y) {
    if (!trailElement) return;

    const path = trailElement.querySelector('path');
    if (!path) return;

    const d = points.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');
    path.setAttribute('d', d);
  }

  // Remove trail with fade out
  function removeTrail() {
    if (!trailElement) return;

    const path = trailElement.querySelector('path');
    if (path) {
      path.style.transition = 'opacity 0.5s';
      path.style.opacity = '0';

      setTimeout(() => {
        if (trailElement && trailElement.parentNode) {
          trailElement.parentNode.removeChild(trailElement);
        }
        trailElement = null;
      }, 500);
    }
  }

  // Cancel gesture
  function cancelGesture() {
    isCapturing = false;
    points = [];
    if (endTimer) {
      clearTimeout(endTimer);
      endTimer = null;
    }
    removeTrail();
  }

  // Process gesture
  function processGesture() {
    if (endTimer) {
      clearTimeout(endTimer);
      endTimer = null;
    }

    const directionSeq = extractDirectionSequence();

    if (!directionSeq || directionSeq.length === 0) {
      removeTrail();
      return;
    }

    const action = DEFAULT_GESTURES[directionSeq];

    if (action) {
      showFeedback(action);

      chrome.runtime.sendMessage({
        type: 'executeAction',
        action: action
      });
    }

    removeTrail();
  }

  // Extract direction sequence
  function extractDirectionSequence() {
    if (points.length < 2) return null;

    const first = points[0];
    const last = points[points.length - 1];
    const totalDx = last.x - first.x;
    const totalDy = last.y - first.y;
    const totalDistance = Math.sqrt(totalDx * totalDx + totalDy * totalDy);

    if (totalDistance < MIN_DISTANCE) return null;

    const segments = simplifyPath(points, 20);
    const directions = [];

    for (let i = 1; i < segments.length; i++) {
      const dx = segments[i].x - segments[i - 1].x;
      const dy = segments[i].y - segments[i - 1].y;

      if (Math.abs(dx) > Math.abs(dy)) {
        directions.push(dx > 0 ? 'right' : 'left');
      } else {
        directions.push(dy > 0 ? 'down' : 'up');
      }
    }

    const uniqueDirs = [];
    for (const dir of directions) {
      if (uniqueDirs.length === 0 || uniqueDirs[uniqueDirs.length - 1] !== dir) {
        uniqueDirs.push(dir);
      }
    }

    return uniqueDirs.join('-');
  }

  // Simplify path
  function simplifyPath(points, tolerance) {
    if (points.length <= 2) return points;

    const simplified = [points[0]];
    let last = points[0];

    for (let i = 1; i < points.length; i++) {
      const dx = points[i].x - last.x;
      const dy = points[i].y - last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist >= tolerance) {
        simplified.push(points[i]);
        last = points[i];
      }
    }

    if (simplified[simplified.length - 1] !== points[points.length - 1]) {
      simplified.push(points[points.length - 1]);
    }

    return simplified;
  }

  // Show feedback
  function showFeedback(action) {
    if (!document.getElementById('gesture-feedback-style')) {
      const style = document.createElement('style');
      style.id = 'gesture-feedback-style';
      style.textContent = `
        @keyframes fadeOut {
          0% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(0.8); }
        }
      `;
      document.head.appendChild(style);
    }

    const last = points[points.length - 1];

    feedbackElement = document.createElement('div');
    feedbackElement.style.cssText = `
      position: fixed;
      top: ${last.y - 20}px;
      left: ${last.x - 20}px;
      width: 40px;
      height: 40px;
      background: rgba(66, 133, 244, 0.8);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 14px;
      font-weight: bold;
      z-index: 2147483647;
      pointer-events: none;
      animation: fadeOut 0.8s forwards;
    `;

    const actionLabels = {
      closeTab: '✕',
      reloadTab: '↻',
      goBack: '←',
      goForward: '→',
      nextTab: '⇄',
      undoCloseTab: '↩'
    };

    feedbackElement.textContent = actionLabels[action] || action;
    document.body.appendChild(feedbackElement);

    setTimeout(() => {
      if (feedbackElement && feedbackElement.parentNode) {
        feedbackElement.parentNode.removeChild(feedbackElement);
      }
      feedbackElement = null;
    }, 800);
  }

  // Listen for enable/disable updates
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'enabledChanged') {
      if (message.enabled) {
        addListeners();
      } else {
        removeListeners();
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();