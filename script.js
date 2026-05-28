/* ==========================================================================
   Chronos Core Logic - Digital Clock Dashboard JS
   ========================================================================== */

// --- Settings & State Initialization ---
let settings = {
  theme: 'dark',
  format12: true,
  showSeconds: true,
  glowEnabled: true,
  chimeEnabled: false,
  timeZone: 'local',
  chimeProfile: 'chord',
  chimeVolume: 50
};

// Zen Mode State
let zenModeActive = false;

const TIMEZONE_DB = [
  { name: "Local Time (Default)", value: "local" },
  { name: "India (New Delhi)", value: "Asia/Kolkata" },
  { name: "United States (New York)", value: "America/New_York" },
  { name: "United States (Los Angeles)", value: "America/Los_Angeles" },
  { name: "United States (Chicago)", value: "America/Chicago" },
  { name: "United States (Denver)", value: "America/Denver" },
  { name: "United Kingdom (London)", value: "Europe/London" },
  { name: "Japan (Tokyo)", value: "Asia/Tokyo" },
  { name: "Australia (Sydney)", value: "Australia/Sydney" },
  { name: "Australia (Melbourne)", value: "Australia/Melbourne" },
  { name: "Singapore", value: "Asia/Singapore" },
  { name: "France (Paris)", value: "Europe/Paris" },
  { name: "Germany (Berlin)", value: "Europe/Berlin" },
  { name: "Brazil (São Paulo)", value: "America/Sao_Paulo" },
  { name: "UAE (Dubai)", value: "Asia/Dubai" },
  { name: "Canada (Toronto)", value: "America/Toronto" },
  { name: "Canada (Vancouver)", value: "America/Vancouver" },
  { name: "China (Beijing)", value: "Asia/Shanghai" },
  { name: "Hong Kong", value: "Asia/Hong_Kong" },
  { name: "South Korea (Seoul)", value: "Asia/Seoul" },
  { name: "South Africa (Johannesburg)", value: "Africa/Johannesburg" },
  { name: "Saudi Arabia (Riyadh)", value: "Asia/Riyadh" },
  { name: "Turkey (Istanbul)", value: "Europe/Istanbul" },
  { name: "Russia (Moscow)", value: "Europe/Moscow" },
  { name: "Egypt (Cairo)", value: "Africa/Cairo" },
  { name: "New Zealand (Auckland)", value: "Pacific/Auckland" },
  { name: "Mexico (Mexico City)", value: "America/Mexico_City" },
  { name: "Argentina (Buenos Aires)", value: "America/Argentina/Buenos_Aires" },
  { name: "Switzerland (Zurich)", value: "Europe/Zurich" },
  { name: "Spain (Madrid)", value: "Europe/Madrid" },
  { name: "Italy (Rome)", value: "Europe/Rome" },
  { name: "Thailand (Bangkok)", value: "Asia/Bangkok" },
  { name: "Indonesia (Jakarta)", value: "Asia/Jakarta" },
  { name: "Malaysia (Kuala Lumpur)", value: "Asia/Kuala_Lumpur" },
  { name: "Philippines (Manila)", value: "Asia/Manila" }
];

// Hourly chime tracking variables
let lastChimedHour = -1;
let audioCtx = null;

// Stopwatch State
let swStartTime = 0;
let swElapsedTime = 0;
let swRunning = false;
let swAnimationFrameId = null;
let swLaps = [];

// Timer State
let tmDuration = 300; // default 5 minutes
let tmTimeLeft = 300;
let tmConfiguredDuration = 300; // Stores the user's custom configured duration
let tmRunning = false;
let tmEndTime = 0;
let tmAnimationFrameId = null;

// Timezone search active item index for keyboard navigation
let activeSearchIndex = -1;

// Alarm State
let alarms = [];
let snoozedAlarms = [];
let activeRunningAlarm = null;
let alarmAudioInterval = null;
let clockTimeoutId = null;

// --- Page Initialization ---
window.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  
  // Populate alarm minutes dropdown
  const alarmMinuteSelect = document.getElementById('alarm-minute');
  if (alarmMinuteSelect) {
    for (let i = 0; i < 60; i++) {
      const val = String(i).padStart(2, '0');
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = val;
      alarmMinuteSelect.appendChild(opt);
    }
  }
  
  loadAlarms();
  tickClock();

  // Resume AudioContext on first user interaction
  const initAudioOnInteraction = () => {
    getAudioContext();
    document.removeEventListener('click', initAudioOnInteraction);
    document.removeEventListener('keydown', initAudioOnInteraction);
  };
  document.addEventListener('click', initAudioOnInteraction);
  document.addEventListener('keydown', initAudioOnInteraction);

  // Close search results dropdown on click outside
  document.addEventListener('click', (e) => {
    const searchContainer = document.querySelector('.search-container');
    const results = document.getElementById('tz-search-results');
    if (searchContainer && results && !searchContainer.contains(e.target)) {
      results.classList.add('hidden');
    }
  });

  // Keyboard Shortcuts Listener
  document.addEventListener('keydown', (e) => {
    // Exclude when typing inside input, select, or editable boxes
    const active = document.activeElement;
    if (active && (
      active.tagName === 'INPUT' || 
      active.tagName === 'SELECT' || 
      active.tagName === 'TEXTAREA' || 
      active.isContentEditable
    )) {
      return;
    }
    
    const key = e.key.toLowerCase();
    
    if (key === 'escape') {
      if (activeRunningAlarm) {
        e.preventDefault();
        dismissAlarm();
      } else if (zenModeActive) {
        e.preventDefault();
        toggleZenMode();
      }
    } else if (key === 'z') {
      e.preventDefault();
      toggleZenMode();
    } else if (key === 't') {
      e.preventDefault();
      toggleTheme();
    } else if (e.key === ' ' || key === 'spacebar') {
      e.preventDefault();
      toggleStopwatch();
    } else if (key === 's') {
      e.preventDefault();
      toggleTimer();
    } else if (key === 'r') {
      e.preventDefault();
      if (swRunning) {
        addLap();
      } else {
        resetStopwatch();
      }
    }
  });
});

function tickClock() {
  updateClock();
  
  // Align update exactly to system clock second boundaries
  const now = Date.now();
  const delay = 1000 - (now % 1000);
  
  if (clockTimeoutId) clearTimeout(clockTimeoutId);
  clockTimeoutId = setTimeout(tickClock, delay);
}

// --- Local Storage Management ---
function loadSettings() {
  const stored = localStorage.getItem('chronos_settings');
  if (stored) {
    try {
      settings = { ...settings, ...JSON.parse(stored) };
    } catch (e) {
      console.error("Failed to parse settings:", e);
    }
  }
  applySettings();
}

function saveSettings() {
  localStorage.setItem('chronos_settings', JSON.stringify(settings));
}

function applySettings() {
  // Apply Theme
  const body = document.body;
  if (settings.theme === 'light') {
    body.classList.remove('dark-theme');
    body.classList.add('light-theme');
  } else {
    body.classList.remove('light-theme');
    body.classList.add('dark-theme');
  }
  updateThemeIcons();

  // Apply Form Inputs
  document.getElementById('format-toggle').checked = settings.format12;
  document.getElementById('seconds-toggle').checked = settings.showSeconds;
  document.getElementById('glow-toggle').checked = settings.glowEnabled;
  document.getElementById('chime-toggle').checked = settings.chimeEnabled;

  // Apply Chime Sub-options Visibility
  const chimeSub = document.getElementById('chime-suboptions');
  if (chimeSub) {
    if (settings.chimeEnabled) {
      chimeSub.classList.remove('hidden');
    } else {
      chimeSub.classList.add('hidden');
    }
  }

  // Sync Chime Select and Volume
  const profileSelect = document.getElementById('chime-profile-select');
  if (profileSelect && settings.chimeProfile) {
    profileSelect.value = settings.chimeProfile;
  }
  const volumeSlider = document.getElementById('chime-volume-slider');
  const volumeLbl = document.getElementById('chime-volume-lbl');
  if (volumeSlider && volumeLbl && settings.chimeVolume !== undefined) {
    volumeSlider.value = settings.chimeVolume;
    volumeLbl.textContent = `${settings.chimeVolume}%`;
  }

  // Apply Glow Visibility
  const glow = document.getElementById('clock-glow');
  if (glow) {
    glow.style.opacity = settings.glowEnabled ? '1' : '0';
  }

  // Apply Seconds Visibility
  const secondsSpan = document.getElementById('seconds');
  const secondsColon = document.querySelector('.seconds-colon');
  if (secondsSpan && secondsColon) {
    if (settings.showSeconds) {
      secondsSpan.style.display = 'inline';
      secondsColon.style.display = 'inline';
    } else {
      secondsSpan.style.display = 'none';
      secondsColon.style.display = 'none';
    }
  }

  // Apply Timezone Search Value
  const searchInput = document.getElementById('tz-search-input');
  if (searchInput) {
    const tzItem = TIMEZONE_DB.find(item => item.value === settings.timeZone);
    searchInput.value = tzItem ? tzItem.name : settings.timeZone;
  }
  
  lastSecond = -1; // Force immediate re-render of throttled metrics/world clocks
}

// --- Theme Controls ---
function toggleTheme() {
  if (settings.theme === 'dark') {
    settings.theme = 'light';
  } else {
    settings.theme = 'dark';
  }
  saveSettings();
  applySettings();
}

function updateThemeIcons() {
  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');
  if (sunIcon && moonIcon) {
    if (settings.theme === 'dark') {
      sunIcon.classList.remove('hidden');
      moonIcon.classList.add('hidden');
    } else {
      sunIcon.classList.add('hidden');
      moonIcon.classList.remove('hidden');
    }
  }
}

// --- Setting Action Handlers ---
function toggleFormat() {
  settings.format12 = document.getElementById('format-toggle').checked;
  saveSettings();
  lastSecond = -1; // Force immediate re-render of throttled metrics/world clocks
  updateClock(); // instantly reflect format changes
}

function toggleSeconds() {
  settings.showSeconds = document.getElementById('seconds-toggle').checked;
  saveSettings();
  applySettings();
}

function toggleGlow() {
  settings.glowEnabled = document.getElementById('glow-toggle').checked;
  saveSettings();
  applySettings();
}

function toggleChime() {
  settings.chimeEnabled = document.getElementById('chime-toggle').checked;
  saveSettings();
  applySettings();
}

function showTimezoneDropdown() {
  const input = document.getElementById('tz-search-input');
  const results = document.getElementById('tz-search-results');
  if (results && input) {
    results.classList.remove('hidden');
    input.select(); // Highlight the text for easy editing/deletion
    filterTimezones(true); // Populate with the full list on focus
  }
}

function filterTimezones(forceAll = false) {
  const input = document.getElementById('tz-search-input');
  const results = document.getElementById('tz-search-results');
  if (!input || !results) return;
  
  activeSearchIndex = -1; // Reset selection index on new query
  const query = forceAll ? "" : input.value.trim().toLowerCase();
  results.innerHTML = '';
  
  const filtered = TIMEZONE_DB.filter(item => {
    return item.name.toLowerCase().includes(query) || item.value.toLowerCase().includes(query);
  });
  
  if (filtered.length === 0) {
    const div = document.createElement('div');
    div.className = 'search-item';
    div.style.color = 'var(--text-muted)';
    div.style.cursor = 'default';
    div.textContent = "No matches found";
    results.appendChild(div);
  } else {
    filtered.forEach(item => {
      const div = document.createElement('div');
      div.className = 'search-item';
      div.textContent = item.name;
      div.onclick = (e) => {
        e.stopPropagation(); // prevent input focus re-trigger
        selectTimezone(item.value, item.name);
      };
      results.appendChild(div);
    });
  }
}

function selectTimezone(value, name) {
  settings.timeZone = value;
  saveSettings();
  applySettings();
  updateClock();
  
  const input = document.getElementById('tz-search-input');
  if (input) {
    input.blur(); // Remove focus from search bar
  }
  
  const results = document.getElementById('tz-search-results');
  if (results) {
    results.classList.add('hidden');
  }
}

function selectTimezonePreset(timezone) {
  settings.timeZone = timezone;
  saveSettings();
  applySettings(); // sync dropdown and other settings
  updateClock(); // instantly reflect timezone changes
}

// --- Clock Logic ---
function updateClock() {
  const tzComp = getTimezoneComponents(settings.timeZone);
  const now = tzComp.date;
  
  // Extract time parts
  let hoursRaw = tzComp.hours;
  let minutesRaw = tzComp.minutes;
  let secondsRaw = tzComp.seconds;
  
  // 12 vs 24 hour calculations
  let hoursDisplay = hoursRaw;
  let ampmDisplay = '';
  
  if (settings.format12) {
    ampmDisplay = hoursRaw >= 12 ? 'PM' : 'AM';
    hoursDisplay = hoursRaw % 12;
    hoursDisplay = hoursDisplay ? hoursDisplay : 12; // 0 hour should be 12
  }
  
  // Set time DOM elements (zero padded)
  document.getElementById('hours').textContent = String(hoursDisplay).padStart(2, '0');
  document.getElementById('minutes').textContent = String(minutesRaw).padStart(2, '0');
  document.getElementById('seconds').textContent = String(secondsRaw).padStart(2, '0');
  
  // Update AM/PM indicator visibility
  const ampmTag = document.getElementById('ampm');
  if (settings.format12) {
    ampmTag.textContent = ampmDisplay;
    ampmTag.style.display = 'inline-block';
  } else {
    ampmTag.style.display = 'none';
  }
  
  // Blinking colons (every alternate half second, using CSS or class transition)
  const colons = document.querySelectorAll('.colon');
  colons.forEach(c => {
    c.style.opacity = secondsRaw % 2 === 0 ? '1' : '0.4';
  });

  // Check hourly chime
  if (minutesRaw === 0 && secondsRaw === 0) {
    if (lastChimedHour !== hoursRaw) {
      triggerHourlyChime(hoursRaw);
      lastChimedHour = hoursRaw;
    }
  }

  // Check alarms and snoozes
  checkAlarmsAndSnoozes(tzComp);

  // Update Dynamic Metrics (Progress bars & metadata)
  updateTimeMetrics(hoursRaw, minutesRaw, secondsRaw, now);
}

function updateGreeting() {
  const now = new Date();
  const hour = now.getHours();
  let greeting = 'Welcome';
  
  if (hour >= 5 && hour < 12) {
    greeting = 'Good Morning';
  } else if (hour >= 12 && hour < 17) {
    greeting = 'Good Afternoon';
  } else if (hour >= 17 && hour < 22) {
    greeting = 'Good Evening';
  } else {
    greeting = 'Good Night';
  }
  
  const greetMsg = document.getElementById('greeting-message');
  if (greetMsg) {
    greetMsg.textContent = greeting;
  }
}

let lastSecond = -1;

// Update the current dates and daily progress meters
function updateTimeMetrics(h, m, s, now) {
  if (s !== lastSecond) {
    // Update Greeting
    updateGreeting();

    // Update calendar date
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const calendarStr = now.toLocaleDateString(undefined, dateOptions);
    document.getElementById('calendar-date').textContent = calendarStr;

    // Day Complete % (secs in day: 86400)
    const daySecs = (h * 3600) + (m * 60) + s;
    const pctDay = Math.floor((daySecs / 86400) * 100);
    document.getElementById('pct-day').textContent = `${pctDay}%`;
    document.getElementById('bar-day').style.width = `${pctDay}%`;

    // Hour Complete % (secs in hour: 3600)
    const hourSecs = (m * 60) + s;
    const pctHour = Math.floor((hourSecs / 3600) * 100);
    document.getElementById('pct-hour').textContent = `${pctHour}%`;
    document.getElementById('bar-hour').style.width = `${pctHour}%`;

    // Minute Complete % (secs in minute: 60)
    const pctMinute = Math.floor((s / 60) * 100);
    document.getElementById('pct-minute').textContent = `${pctMinute}%`;
    document.getElementById('bar-minute').style.width = `${pctMinute}%`;
    
    // Update World Clocks List (moved here for 1-second throttling)
    updateWorldClocks();
    
    lastSecond = s;
  }

}

// --- Synthesized Web Audio API Hourly Chime ---
function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playSynthesizedChime() {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    
    const volumeFraction = (settings.chimeVolume !== undefined ? settings.chimeVolume : 50) / 100;
    
    // Create gain node for volume envelope
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, now);
    
    if (settings.chimeProfile === 'beep') {
      // Retro Digital Beep
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1000, now); // high pitch
      
      gainNode.gain.linearRampToValueAtTime(volumeFraction * 0.15, now + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.15); // short decay
      
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (settings.chimeProfile === 'woodblock') {
      // Soft Woodblock
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now); // low-mid pitch
      
      gainNode.gain.linearRampToValueAtTime(volumeFraction * 0.35, now + 0.005);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.08); // ultra fast decay
      
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (settings.chimeProfile === 'marimba') {
      // Mellow Marimba
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const nodeGain1 = ctx.createGain();
      const nodeGain2 = ctx.createGain();
      
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(440, now); // Fundamental A4
      nodeGain1.gain.setValueAtTime(0, now);
      nodeGain1.gain.linearRampToValueAtTime(volumeFraction * 0.3, now + 0.005);
      nodeGain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now); // 2nd Harmonic A5
      nodeGain2.gain.setValueAtTime(0, now);
      nodeGain2.gain.linearRampToValueAtTime(volumeFraction * 0.1, now + 0.005);
      nodeGain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      
      osc1.connect(nodeGain1);
      nodeGain1.connect(ctx.destination);
      osc2.connect(nodeGain2);
      nodeGain2.connect(ctx.destination);
      
      osc1.start(now);
      osc1.stop(now + 0.3);
      osc2.start(now);
      osc2.stop(now + 0.2);
    } else if (settings.chimeProfile === 'bowl') {
      // Zen Singing Bowl
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now); // Fundamental C5
      
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(525.00, now); // Beating vibrato
      
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(783.99, now); // G5 overtone
      
      gainNode.gain.linearRampToValueAtTime(volumeFraction * 0.2, now + 0.2); // Slow attack
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 2.5); // Long decay
      
      osc1.connect(gainNode);
      osc2.connect(gainNode);
      osc3.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      
      osc1.stop(now + 2.6);
      osc2.stop(now + 2.6);
      osc3.stop(now + 2.6);
    } else if (settings.chimeProfile === 'laser') {
      // Retro Arcade Laser
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.28); // Slide pitch down
      
      gainNode.gain.linearRampToValueAtTime(volumeFraction * 0.25, now + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.3); // Quick decay
      
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.35);
    } else {
      // Prism Chord (Default: E5 + A5 chords)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880.00, now);
      
      gainNode.gain.linearRampToValueAtTime(volumeFraction * 0.25, now + 0.05); // volume peak
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 1.4); // decay over 1.4s
      
      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc1.start(now);
      osc2.start(now);
      
      // Stop oscillators after decay is completed to save performance
      osc1.stop(now + 1.5);
      osc2.stop(now + 1.5);
    }
  } catch (error) {
    console.warn("Chime AudioContext blocked or failed to initialize:", error);
  }
}

function triggerHourlyChime(hour) {
  console.log(`[Hourly Chime] Time is exactly ${String(hour).padStart(2, '0')}:00:00. Chime triggered.`);
  if (settings.chimeEnabled) {
    playSynthesizedChime();
  }
}

function triggerTestChime() {
  // Test chime overrides settings.chimeEnabled check so users can hear it immediately
  console.log("[Hourly Chime] Play test chime.");
  playSynthesizedChime();
}

// --- Stopwatch Functionality ---
function toggleStopwatch() {
  const startBtn = document.getElementById('sw-start');
  const startBtnText = document.getElementById('sw-start-text');
  const lapBtn = document.getElementById('sw-lap');
  const resetBtn = document.getElementById('sw-reset');
  
  if (swRunning) {
    // PAUSE
    swRunning = false;
    cancelAnimationFrame(swAnimationFrameId);
    swElapsedTime += Date.now() - swStartTime;
    
    if (startBtnText) startBtnText.textContent = "Resume";
    if (startBtn) startBtn.className = "btn btn-primary";
    if (lapBtn) lapBtn.disabled = true;
    if (resetBtn) resetBtn.disabled = false;
  } else {
    // START
    swRunning = true;
    swStartTime = Date.now();
    swAnimationFrameId = requestAnimationFrame(stopwatchStep);
    
    if (startBtnText) startBtnText.textContent = "Pause";
    if (startBtn) startBtn.className = "btn btn-secondary";
    if (lapBtn) lapBtn.disabled = false;
    if (resetBtn) resetBtn.disabled = true;
  }
}

function stopwatchStep() {
  if (!swRunning) return;
  const currentElapsed = swElapsedTime + (Date.now() - swStartTime);
  updateStopwatchDisplay(currentElapsed);
  swAnimationFrameId = requestAnimationFrame(stopwatchStep);
}

function updateStopwatchDisplay(elapsed) {
  const display = document.getElementById('sw-time');
  const ms = elapsed % 1000;
  const cs = String(Math.floor(ms / 10)).padStart(2, '0');
  const totalSecs = Math.floor(elapsed / 1000);
  const s = String(totalSecs % 60).padStart(2, '0');
  const m = String(Math.floor(totalSecs / 60)).padStart(2, '0');
  
  if (display) {
    display.textContent = `${m}:${s}.${cs}`;
  }
}

function formatMsToTime(elapsed) {
  const ms = elapsed % 1000;
  const cs = String(Math.floor(ms / 10)).padStart(2, '0');
  const totalSecs = Math.floor(elapsed / 1000);
  const s = String(totalSecs % 60).padStart(2, '0');
  const m = String(Math.floor(totalSecs / 60)).padStart(2, '0');
  return `${m}:${s}.${cs}`;
}

function renderLaps() {
  const lapsList = document.getElementById('sw-laps');
  if (!lapsList) return;
  
  lapsList.innerHTML = '';
  
  if (swLaps.length === 0) return;
  
  // Find fastest and slowest lap durations
  let fastestDuration = Infinity;
  let slowestDuration = -Infinity;
  
  if (swLaps.length > 1) {
    swLaps.forEach(l => {
      if (l.duration < fastestDuration) fastestDuration = l.duration;
      if (l.duration > slowestDuration) slowestDuration = l.duration;
    });
  }
  
  swLaps.forEach(l => {
    const li = document.createElement('li');
    li.className = 'lap-item';
    
    // Highlight fastest and slowest if there's more than 1 lap record
    if (swLaps.length > 1) {
      if (l.duration === fastestDuration) {
        li.classList.add('lap-fastest');
      } else if (l.duration === slowestDuration) {
        li.classList.add('lap-slowest');
      }
    }
    
    const lapNum = document.createElement('span');
    lapNum.className = 'lap-number';
    lapNum.textContent = `Lap ${l.number}`;
    
    const lapVal = document.createElement('span');
    lapVal.className = 'lap-time';
    lapVal.textContent = formatMsToTime(l.duration);
    
    li.appendChild(lapNum);
    li.appendChild(lapVal);
    lapsList.appendChild(li); // List is pre-sorted because we unshifted swLaps
  });
}

function updateLapStats() {
  const statsDiv = document.getElementById('sw-stats');
  if (!statsDiv) return;
  
  if (swLaps.length === 0) {
    statsDiv.classList.add('hidden');
    return;
  }
  
  statsDiv.classList.remove('hidden');
  
  let minVal = Infinity;
  let maxVal = -Infinity;
  let sumVal = 0;
  
  swLaps.forEach(l => {
    if (l.duration < minVal) minVal = l.duration;
    if (l.duration > maxVal) maxVal = l.duration;
    sumVal += l.duration;
  });
  
  const avgVal = sumVal / swLaps.length;
  
  document.getElementById('sw-stat-fastest').textContent = formatMsToTime(minVal);
  document.getElementById('sw-stat-slowest').textContent = formatMsToTime(maxVal);
  document.getElementById('sw-stat-avg').textContent = formatMsToTime(avgVal);
}

function resetStopwatch() {
  swRunning = false;
  cancelAnimationFrame(swAnimationFrameId);
  swElapsedTime = 0;
  updateStopwatchDisplay(0);
  
  const startBtn = document.getElementById('sw-start');
  const startBtnText = document.getElementById('sw-start-text');
  const lapBtn = document.getElementById('sw-lap');
  const resetBtn = document.getElementById('sw-reset');
  
  if (startBtnText) startBtnText.textContent = "Start";
  if (startBtn) startBtn.className = "btn btn-primary";
  if (lapBtn) lapBtn.disabled = true;
  if (resetBtn) resetBtn.disabled = true;
  
  // Clear laps
  swLaps = [];
  renderLaps();
  updateLapStats();
}

function addLap() {
  if (!swRunning) return;
  
  const currentElapsed = swElapsedTime + (Date.now() - swStartTime);
  
  // Calculate lap duration
  const prevCumulative = swLaps.length > 0 ? swLaps[0].cumulative : 0;
  const lapDuration = currentElapsed - prevCumulative;
  
  const lapInfo = {
    number: swLaps.length + 1,
    cumulative: currentElapsed,
    duration: lapDuration
  };
  
  swLaps.unshift(lapInfo); // Prepend lap info
  
  renderLaps();
  updateLapStats();
}

function setTimerFromInputs() {
  if (tmRunning) return;
  
  const minInput = document.getElementById('tm-input-min');
  const secInput = document.getElementById('tm-input-sec');
  
  if (minInput && secInput) {
    let mins = parseInt(minInput.value) || 0;
    let secs = parseInt(secInput.value) || 0;
    
    // Clamp limits in memory (do not format values back to input during typing)
    if (mins < 0) mins = 0;
    if (mins > 99) mins = 99;
    if (secs < 0) secs = 0;
    if (secs > 59) secs = 59;
    
    tmDuration = mins * 60 + secs;
    tmTimeLeft = tmDuration;
    tmConfiguredDuration = tmDuration;
    
    const resetBtn = document.getElementById('tm-reset');
    if (resetBtn) {
      resetBtn.disabled = false;
    }
  }
}

function formatTimerInputsOnBlur() {
  const minInput = document.getElementById('tm-input-min');
  const secInput = document.getElementById('tm-input-sec');
  
  if (minInput && secInput) {
    let mins = parseInt(minInput.value) || 0;
    let secs = parseInt(secInput.value) || 0;
    
    if (mins < 0) mins = 0;
    if (mins > 99) mins = 99;
    if (secs < 0) secs = 0;
    if (secs > 59) {
      mins += Math.floor(secs / 60);
      secs = secs % 60;
      if (mins > 99) mins = 99;
    }
    
    minInput.value = String(mins).padStart(2, '0');
    secInput.value = String(secs).padStart(2, '0');
    
    tmDuration = mins * 60 + secs;
    tmTimeLeft = tmDuration;
    tmConfiguredDuration = tmDuration;
  }
}

function adjustTimer(secs) {
  if (tmRunning) {
    tmTimeLeft += secs;
    if (tmTimeLeft > 5999) tmTimeLeft = 5999;
    if (tmTimeLeft < 0) tmTimeLeft = 0;
    tmEndTime = Date.now() + tmTimeLeft * 1000;
    updateTimerDisplay(tmTimeLeft);
    return;
  }
  
  tmDuration += secs;
  
  // Cap at 99 minutes 59 seconds
  if (tmDuration > 5999) tmDuration = 5999;
  if (tmDuration < 0) tmDuration = 0;
  
  tmTimeLeft = tmDuration;
  tmConfiguredDuration = tmDuration;
  updateTimerDisplay(tmTimeLeft);
  
  const resetBtn = document.getElementById('tm-reset');
  if (resetBtn) {
    resetBtn.disabled = false;
  }
}

function toggleTimer() {
  const startBtn = document.getElementById('tm-start');
  const startBtnText = document.getElementById('tm-start-text');
  const resetBtn = document.getElementById('tm-reset');
  const minInput = document.getElementById('tm-input-min');
  const secInput = document.getElementById('tm-input-sec');
  
  if (tmRunning) {
    // PAUSE
    tmRunning = false;
    cancelAnimationFrame(tmAnimationFrameId);
    
    if (startBtnText) startBtnText.textContent = "Start";
    if (startBtn) startBtn.className = "btn btn-primary";
    
    if (minInput) minInput.disabled = false;
    if (secInput) secInput.disabled = false;
  } else {
    // START
    if (tmTimeLeft <= 0) return; // Cannot start empty timer
    
    tmRunning = true;
    tmEndTime = Date.now() + tmTimeLeft * 1000;
    tmAnimationFrameId = requestAnimationFrame(timerStep);
    
    if (startBtnText) startBtnText.textContent = "Pause";
    if (startBtn) startBtn.className = "btn btn-secondary";
    if (resetBtn) resetBtn.disabled = false;
    
    if (minInput) minInput.disabled = true;
    if (secInput) secInput.disabled = true;
  }
}

function timerStep() {
  if (!tmRunning) return;
  
  const remainingMs = tmEndTime - Date.now();
  
  if (remainingMs <= 0) {
    // TIMER EXPIRED
    tmTimeLeft = 0;
    updateTimerDisplay(0);
    tmRunning = false;
    
    // Play sound alert (using synthesized chime)
    playSynthesizedChime();
    
    // Console log alert
    console.log("[Countdown Timer] Time is up!");
    
    // Reset controls
    const startBtn = document.getElementById('tm-start');
    const startBtnText = document.getElementById('tm-start-text');
    const resetBtn = document.getElementById('tm-reset');
    const minInput = document.getElementById('tm-input-min');
    const secInput = document.getElementById('tm-input-sec');
    
    if (startBtnText) startBtnText.textContent = "Start";
    if (startBtn) startBtn.className = "btn btn-primary";
    if (resetBtn) resetBtn.disabled = true;
    
    if (minInput) minInput.disabled = false;
    if (secInput) secInput.disabled = false;
    
    // Flash Timer Display Inputs
    if (minInput && secInput) {
      minInput.style.color = 'var(--accent-tertiary)';
      secInput.style.color = 'var(--accent-tertiary)';
      setTimeout(() => {
        minInput.style.color = 'var(--text-primary)';
        secInput.style.color = 'var(--text-primary)';
      }, 2000);
    }
    
    tmDuration = tmConfiguredDuration; // Reset to configured duration
    tmTimeLeft = tmDuration;
    updateTimerDisplay(tmTimeLeft);
  } else {
    tmTimeLeft = Math.ceil(remainingMs / 1000);
    updateTimerDisplay(tmTimeLeft);
    tmAnimationFrameId = requestAnimationFrame(timerStep);
  }
}

function resetTimer() {
  tmRunning = false;
  cancelAnimationFrame(tmAnimationFrameId);
  
  tmDuration = tmConfiguredDuration; // Reset to configured duration
  tmTimeLeft = tmDuration;
  updateTimerDisplay(tmTimeLeft);
  
  const startBtn = document.getElementById('tm-start');
  const startBtnText = document.getElementById('tm-start-text');
  const resetBtn = document.getElementById('tm-reset');
  const minInput = document.getElementById('tm-input-min');
  const secInput = document.getElementById('tm-input-sec');
  
  if (startBtnText) startBtnText.textContent = "Start";
  if (startBtn) startBtn.className = "btn btn-primary";
  if (resetBtn) resetBtn.disabled = true;
  
  if (minInput) minInput.disabled = false;
  if (secInput) secInput.disabled = false;
}

function updateTimerDisplay(seconds) {
  const minInput = document.getElementById('tm-input-min');
  const secInput = document.getElementById('tm-input-sec');
  if (!minInput || !secInput) return;
  
  const m = String(Math.floor(seconds / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  minInput.value = m;
  secInput.value = s;
}

// --- Timezone & World Clock Helper Functions ---
function getTimezoneComponents(timezone) {
  const now = new Date();
  if (!timezone || timezone === 'local') {
    return {
      hours: now.getHours(),
      minutes: now.getMinutes(),
      seconds: now.getSeconds(),
      date: now
    };
  }
  
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'long'
    });
    
    const parts = formatter.formatToParts(now);
    const partMap = {};
    parts.forEach(p => partMap[p.type] = p.value);
    
    let hVal = parseInt(partMap.hour);
    if (isNaN(hVal)) hVal = now.getHours();
    if (hVal === 24) hVal = 0; // Handle midnight boundary output variations
    
    let mVal = parseInt(partMap.minute);
    if (isNaN(mVal)) mVal = now.getMinutes();
    
    let sVal = parseInt(partMap.second);
    if (isNaN(sVal)) sVal = now.getSeconds();
    
    let yVal = parseInt(partMap.year) || now.getFullYear();
    let moVal = parseInt(partMap.month) - 1;
    if (isNaN(moVal)) moVal = now.getMonth();
    let dVal = parseInt(partMap.day) || now.getDate();

    const tzDate = new Date(yVal, moVal, dVal, hVal, mVal, sVal);
    
    return {
      hours: hVal,
      minutes: mVal,
      seconds: sVal,
      date: tzDate
    };
  } catch (e) {
    console.error("Error formatting timezone:", timezone, e);
    return {
      hours: now.getHours(),
      minutes: now.getMinutes(),
      seconds: now.getSeconds(),
      date: now
    };
  }
}

function updateWorldClocks() {
  const now = new Date();
  
  const clocks = [
    { id: 'wc-london', tz: 'Europe/London' },
    { id: 'wc-newyork', tz: 'America/New_York' },
    { id: 'wc-tokyo', tz: 'Asia/Tokyo' }
  ];
  
  clocks.forEach(c => {
    const el = document.getElementById(c.id);
    if (el) {
      try {
        const formatter = new Intl.DateTimeFormat('en-US', {
          timeZone: c.tz,
          hour: '2-digit',
          minute: '2-digit',
          second: settings.showSeconds ? '2-digit' : undefined,
          hour12: settings.format12
        });
        el.textContent = formatter.format(now);
      } catch (e) {
        console.error("Error setting world clock:", c.id, e);
      }
    }
  });
}

function getCountryFromTimezone(tz) {
  const tzMap = {
    'Asia/Kolkata': 'India',
    'Asia/Calcutta': 'India',
    'America/New_York': 'United States',
    'America/Los_Angeles': 'United States',
    'America/Chicago': 'United States',
    'America/Denver': 'United States',
    'America/Phoenix': 'United States',
    'America/Anchorage': 'United States',
    'America/Adak': 'United States',
    'Pacific/Honolulu': 'United States',
    'Europe/London': 'United Kingdom',
    'Europe/Paris': 'France',
    'Asia/Tokyo': 'Japan',
    'Australia/Sydney': 'Australia',
    'Australia/Melbourne': 'Australia',
    'Australia/Brisbane': 'Australia',
    'Australia/Adelaide': 'Australia',
    'Australia/Perth': 'Australia',
    'Asia/Singapore': 'Singapore',
    'America/Sao_Paulo': 'Brazil',
    'Asia/Dubai': 'United Arab Emirates',
    'Europe/Berlin': 'Germany',
    'Europe/Rome': 'Italy',
    'Europe/Madrid': 'Spain',
    'Europe/Amsterdam': 'Netherlands',
    'Europe/Brussels': 'Belgium',
    'Europe/Zurich': 'Switzerland',
    'Europe/Vienna': 'Austria',
    'Europe/Stockholm': 'Sweden',
    'Europe/Oslo': 'Norway',
    'Europe/Copenhagen': 'Denmark',
    'Europe/Helsinki': 'Finland',
    'Europe/Athens': 'Greece',
    'Europe/Dublin': 'Ireland',
    'America/Toronto': 'Canada',
    'America/Vancouver': 'Canada',
    'America/Montreal': 'Canada',
    'Asia/Hong_Kong': 'Hong Kong',
    'Asia/Seoul': 'South Korea',
    'Asia/Shanghai': 'China',
    'Africa/Johannesburg': 'South Africa',
    'America/Mexico_City': 'Mexico',
    'America/Argentina/Buenos_Aires': 'Argentina',
    'America/Santiago': 'Chile',
    'America/Bogota': 'Colombia',
    'America/Lima': 'Peru',
    'Asia/Bangkok': 'Thailand',
    'Asia/Jakarta': 'Indonesia',
    'Asia/Manila': 'Philippines',
    'Asia/Kuala_Lumpur': 'Malaysia',
    'Asia/Taipei': 'Taiwan',
    'Asia/Riyadh': 'Saudi Arabia',
    'Asia/Jerusalem': 'Israel',
    'Europe/Moscow': 'Russia',
    'Europe/Istanbul': 'Turkey',
    'Pacific/Auckland': 'New Zealand',
  };
  
  if (tzMap[tz]) {
    return tzMap[tz];
  }
  
  // Fallback: extract and clean up city name from IANA timezone string
  if (tz && tz.includes('/')) {
    const parts = tz.split('/');
    const city = parts[parts.length - 1].replace(/_/g, ' ');
    return city;
  }
  
  return tz || 'Unknown';
}

// --- Zen Mode Toggle Functionality ---
function toggleZenMode() {
  zenModeActive = !zenModeActive;
  const body = document.body;
  const exitBtn = document.getElementById('exit-zen-btn');
  
  if (zenModeActive) {
    body.classList.add('zen-mode');
    if (exitBtn) exitBtn.classList.remove('hidden');
  } else {
    body.classList.remove('zen-mode');
    if (exitBtn) exitBtn.classList.add('hidden');
  }
}

// --- Chime Configuration Change Handlers ---
function changeChimeProfile() {
  const profileSelect = document.getElementById('chime-profile-select');
  if (profileSelect) {
    settings.chimeProfile = profileSelect.value;
    saveSettings();
  }
}

// Volume slider handler
function changeChimeVolume(val) {
  settings.chimeVolume = parseInt(val) || 0;
  const volumeLbl = document.getElementById('chime-volume-lbl');
  if (volumeLbl) {
    volumeLbl.textContent = `${settings.chimeVolume}%`;
  }
  saveSettings();
}

// --- Keyboard Navigation for Timezone Search Dropdown ---
function handleSearchKeydown(e) {
  const results = document.getElementById('tz-search-results');
  if (!results || results.classList.contains('hidden')) return;
  
  const items = results.querySelectorAll('.search-item');
  if (items.length === 0) return;
  
  const validItems = Array.from(items).filter(item => item.style.cursor !== 'default');
  if (validItems.length === 0) return;
  
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeSearchIndex = (activeSearchIndex + 1) % validItems.length;
    updateActiveSearchItem(validItems);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeSearchIndex = (activeSearchIndex - 1 + validItems.length) % validItems.length;
    updateActiveSearchItem(validItems);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (activeSearchIndex >= 0 && activeSearchIndex < validItems.length) {
      validItems[activeSearchIndex].click();
    } else if (validItems.length > 0) {
      validItems[0].click();
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    results.classList.add('hidden');
    e.target.blur();
  }
}

function updateActiveSearchItem(items) {
  items.forEach((item, index) => {
    if (index === activeSearchIndex) {
      item.classList.add('active-search-item');
      item.scrollIntoView({ block: 'nearest' });
    } else {
      item.classList.remove('active-search-item');
    }
  });
}

// --- Alarm System Logic ---
function loadAlarms() {
  const stored = localStorage.getItem('chronos_alarms');
  if (stored) {
    try {
      alarms = JSON.parse(stored);
    } catch (e) {
      console.error("Failed to load alarms:", e);
      alarms = [];
    }
  } else {
    // Initial premium demo alarms for portfolio demonstration
    alarms = [
      { id: 'alarm_demo_1', hour: '07', minute: '00', ampm: 'AM', label: 'Wake Up & Run', enabled: true },
      { id: 'alarm_demo_2', hour: '09', minute: '30', ampm: 'AM', label: 'Morning Standup', enabled: false }
    ];
    saveAlarms();
  }
  renderAlarms();
}

function saveAlarms() {
  localStorage.setItem('chronos_alarms', JSON.stringify(alarms));
}

function renderAlarms() {
  const list = document.getElementById('alarms-list');
  if (!list) return;
  
  list.innerHTML = '';
  
  if (alarms.length === 0) {
    const empty = document.createElement('li');
    empty.style.textAlign = 'center';
    empty.style.padding = '20px';
    empty.style.color = 'var(--text-muted)';
    empty.style.fontSize = '13px';
    empty.textContent = 'No alarms scheduled';
    list.appendChild(empty);
    return;
  }
  
  // Sort alarms by time chronologically
  const sorted = [...alarms].sort((a, b) => {
    const tA = convertTo24hVal(a.hour, a.minute, a.ampm);
    const tB = convertTo24hVal(b.hour, b.minute, b.ampm);
    return tA - tB;
  });
  
  sorted.forEach(alarm => {
    const li = document.createElement('li');
    li.className = `alarm-item${alarm.enabled ? '' : ' disabled'}`;
    li.dataset.id = alarm.id;
    
    const info = document.createElement('div');
    info.className = 'alarm-item-info';
    
    const timeSpan = document.createElement('span');
    timeSpan.className = 'alarm-time';
    timeSpan.textContent = `${alarm.hour}:${alarm.minute} ${alarm.ampm}`;
    
    const labelSpan = document.createElement('span');
    labelSpan.className = 'alarm-label';
    labelSpan.textContent = alarm.label || 'Alarm';
    
    info.appendChild(timeSpan);
    info.appendChild(labelSpan);
    
    const actions = document.createElement('div');
    actions.className = 'alarm-actions';
    
    // Switch container toggle
    const switchLabel = document.createElement('label');
    switchLabel.className = 'switch-container';
    
    const switchInput = document.createElement('input');
    switchInput.type = 'checkbox';
    switchInput.checked = alarm.enabled;
    switchInput.onchange = () => toggleAlarmEnabled(alarm.id);
    
    const switchSlider = document.createElement('span');
    switchSlider.className = 'switch-slider';
    
    switchLabel.appendChild(switchInput);
    switchLabel.appendChild(switchSlider);
    
    // Delete Button
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'alarm-delete-btn';
    deleteBtn.setAttribute('aria-label', 'Delete Alarm');
    deleteBtn.onclick = () => deleteAlarm(alarm.id);
    deleteBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mini-icon">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        <line x1="10" y1="11" x2="10" y2="17"></line>
        <line x1="14" y1="11" x2="14" y2="17"></line>
      </svg>
    `;
    
    actions.appendChild(switchLabel);
    actions.appendChild(deleteBtn);
    
    li.appendChild(info);
    li.appendChild(actions);
    
    list.appendChild(li);
  });
}

function convertTo24hVal(hStr, mStr, ampm) {
  let h = parseInt(hStr);
  const m = parseInt(mStr);
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

function addAlarm() {
  const hourSelect = document.getElementById('alarm-hour');
  const minuteSelect = document.getElementById('alarm-minute');
  const ampmSelect = document.getElementById('alarm-ampm');
  const labelInput = document.getElementById('alarm-label');
  
  if (!hourSelect || !minuteSelect || !ampmSelect || !labelInput) return;
  
  const hour = hourSelect.value;
  const minute = minuteSelect.value;
  const ampm = ampmSelect.value;
  const label = labelInput.value.trim() || 'Alarm';
  
  const newAlarm = {
    id: 'alarm_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    hour,
    minute,
    ampm,
    label,
    enabled: true
  };
  
  alarms.push(newAlarm);
  saveAlarms();
  renderAlarms();
  
  labelInput.value = '';
}

function toggleAlarmEnabled(id) {
  const alarm = alarms.find(a => a.id === id);
  if (alarm) {
    alarm.enabled = !alarm.enabled;
    if (!alarm.enabled) {
      snoozedAlarms = snoozedAlarms.filter(s => s.alarmId !== id);
    }
    saveAlarms();
    renderAlarms();
  }
}

function deleteAlarm(id) {
  alarms = alarms.filter(a => a.id !== id);
  snoozedAlarms = snoozedAlarms.filter(s => s.alarmId !== id);
  if (activeRunningAlarm && activeRunningAlarm.id === id) {
    dismissAlarm();
  }
  saveAlarms();
  renderAlarms();
}

function checkAlarmsAndSnoozes(tzComp) {
  const now = tzComp.date;
  const h24 = tzComp.hours;
  const m = tzComp.minutes;
  const s = tzComp.seconds;
  
  const currentTimeMs = now.getTime();
  
  // 1. Check Snoozed Alarms
  for (let i = snoozedAlarms.length - 1; i >= 0; i--) {
    const snooze = snoozedAlarms[i];
    if (currentTimeMs >= snooze.triggerTime) {
      const alarm = alarms.find(a => a.id === snooze.alarmId);
      if (alarm) {
        if (alarm.enabled) {
          triggerAlarm(alarm);
        }
      }
      snoozedAlarms.splice(i, 1);
    }
  }
  
  // 2. Check Standard Alarms
  if (s === 0) {
    let currentHour12 = h24 % 12;
    currentHour12 = currentHour12 ? currentHour12 : 12;
    const currentAmpm = h24 >= 12 ? 'PM' : 'AM';
    
    const currentHourStr = String(currentHour12).padStart(2, '0');
    const currentMinuteStr = String(m).padStart(2, '0');
    
    alarms.forEach(alarm => {
      if (alarm.enabled) {
        if (alarm.hour === currentHourStr && alarm.minute === currentMinuteStr && alarm.ampm === currentAmpm) {
          const isAlreadySnoozed = snoozedAlarms.some(s => s.alarmId === alarm.id);
          if (!isAlreadySnoozed && (!activeRunningAlarm || activeRunningAlarm.id !== alarm.id)) {
            triggerAlarm(alarm);
          }
        }
      }
    });
  }
}

function triggerAlarm(alarm) {
  if (activeRunningAlarm) {
    dismissAlarm();
  }
  
  activeRunningAlarm = alarm;
  
  // Open modal
  const modal = document.getElementById('alarm-modal');
  if (modal) {
    document.getElementById('alarm-modal-time').textContent = `${alarm.hour}:${alarm.minute} ${alarm.ampm}`;
    document.getElementById('alarm-modal-label').textContent = alarm.label || 'Alarm';
    modal.classList.add('active');
  }
  
  startAlarmSound();
}

// Alarm Sound Playback Loops
function startAlarmSound() {
  if (alarmAudioInterval) return;
  playAlarmSoundPattern();
  alarmAudioInterval = setInterval(playAlarmSoundPattern, 1500);
}

function stopAlarmSound() {
  if (alarmAudioInterval) {
    clearInterval(alarmAudioInterval);
    alarmAudioInterval = null;
  }
}

function playAlarmSoundPattern() {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    
    const volumeFraction = (settings.chimeVolume !== undefined ? settings.chimeVolume : 50) / 100;
    
    // Play a sequence of 3 quick high-pitch beep pulses
    playSingleBeep(ctx, now, 880, 0.08, volumeFraction * 0.35);
    playSingleBeep(ctx, now + 0.15, 880, 0.08, volumeFraction * 0.35);
    playSingleBeep(ctx, now + 0.3, 1100, 0.18, volumeFraction * 0.45);
  } catch (error) {
    console.warn("Synthesized alarm audio pattern playback error:", error);
  }
}

function playSingleBeep(ctx, time, freq, duration, volume) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);
  
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  osc.start(time);
  osc.stop(time + duration + 0.02);
}

function snoozeAlarm() {
  if (!activeRunningAlarm) return;
  
  stopAlarmSound();
  const modal = document.getElementById('alarm-modal');
  if (modal) modal.classList.remove('active');
  
  const snoozeTime = getTimezoneComponents(settings.timeZone).date.getTime() + 5 * 60 * 1000;
  
  snoozedAlarms.push({
    alarmId: activeRunningAlarm.id,
    triggerTime: snoozeTime
  });
  
  console.log(`Alarm "${activeRunningAlarm.label}" snoozed for 5 minutes.`);
  activeRunningAlarm = null;
}

function dismissAlarm() {
  if (!activeRunningAlarm) return;
  
  stopAlarmSound();
  const modal = document.getElementById('alarm-modal');
  if (modal) modal.classList.remove('active');
  
  // Clear any existing snooze record
  snoozedAlarms = snoozedAlarms.filter(s => s.alarmId !== activeRunningAlarm.id);
  
  console.log(`Alarm "${activeRunningAlarm.label}" dismissed.`);
  activeRunningAlarm = null;
}