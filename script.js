const currentTime = document.querySelector('#current-time');
const currentDate = document.querySelector('#current-date');
const alarmForm = document.querySelector('#alarm-form');
const alarmInput = document.querySelector('#alarm-time');
const alarmHourInput = document.querySelector('#alarm-hour');
const alarmMinuteInput = document.querySelector('#alarm-minute');
const alarmPeriodSelect = document.querySelector('#alarm-period');
const ringtoneSelect = document.querySelector('#ringtone');
const alarmLabelInput = document.querySelector('#alarm-label');
const volumeInput = document.querySelector('#volume');
const volumeValue = document.querySelector('#volume-value');
const repeatDailyInput = document.querySelector('#repeat-daily');
const repeatDayInputs = [...document.querySelectorAll('input[name="repeat-day"]')];
const snoozeMinutesSelect = document.querySelector('#snooze-minutes');
const vibrateAlarmInput = document.querySelector('#vibrate-alarm');
const alarmStatus = document.querySelector('#alarm-status');
const alarmList = document.querySelector('#alarm-list');
const clearAlarmButton = document.querySelector('#clear-alarm');
const alarmDialog = document.querySelector('#alarm-dialog');
const dismissAlarmButton = document.querySelector('#dismiss-alarm');
const snoozeAlarmButton = document.querySelector('#snooze-alarm');
const dialogMessage = document.querySelector('#dialog-message');

const MAX_ALARMS = 5;
const ringtoneNotes = {
  classic: { notes: [880, 660], wave: 'triangle' },
  gentle: { notes: [523.25, 659.25, 783.99], wave: 'sine', effect: 'echo' },
  urgent: { notes: [1046.5, 1046.5, 783.99, 1046.5], wave: 'square' },
  morning: { notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25], wave: 'sine', effect: 'echo' },
  digital: { notes: [659.25, 987.77, 659.25, 1318.51], wave: 'square' },
  siren: { notes: [440, 660, 880, 660], wave: 'sawtooth' },
  low: { notes: [220, 196, 174.61, 196], wave: 'sine', duration: 0.55 },
  cosmic: { notes: [261.63, 392, 523.25, 783.99], wave: 'sine', effect: 'echo', duration: 0.5 },
  sparkle: { notes: [1046.5, 1318.51, 1567.98, 2093], wave: 'triangle', effect: 'echo' },
  arcade: { notes: [523.25, 783.99, 1046.5, 783.99, 523.25], wave: 'square', duration: 0.2 }
};
const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let alarms = [];
let activeAlarm = null;
let audioContext = null;
let ringingInterval = null;
let ringtoneNoteIndex = 0;

function formatTime(date) {
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date);
}

function displayAlarmTime(time) {
  const [hour, minute] = time.split(':').map(Number);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

function getSelectedAlarmTime() {
  const hour12 = Number(alarmHourInput.value);
  const minute = Number(alarmMinuteInput.value);
  if (!Number.isInteger(hour12) || hour12 < 1 || hour12 > 12 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return null;
  }
  let hour24 = hour12 % 12;
  if (alarmPeriodSelect.value === 'PM') hour24 += 12;
  return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function isScheduledToday(alarm, day) {
  return alarm.daily || alarm.days.length === 0 || alarm.days.includes(day);
}

function updateClock() {
  const now = new Date();
  currentTime.textContent = formatTime(now);
  currentDate.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // Check every saved alarm against the local time, once at the start of its minute.
  if (now.getSeconds() === 0 && !ringingInterval) {
    const dueAlarm = alarms.find((alarm) => {
      const scheduledTime = alarm.snoozeTime || alarm.time;
      return scheduledTime === nowTime && (alarm.snoozeTime || isScheduledToday(alarm, now.getDay()));
    });
    if (dueAlarm) triggerAlarm(dueAlarm);
  }
}

function playBeep() {
  if (!audioContext || !activeAlarm) return;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const sound = ringtoneNotes[activeAlarm.ringtone] || ringtoneNotes.classic;
  const duration = sound.duration || 0.35;
  oscillator.type = sound.wave;
  oscillator.frequency.value = sound.notes[ringtoneNoteIndex % sound.notes.length];
  ringtoneNoteIndex += 1;
  gain.gain.setValueAtTime(activeAlarm.volume / 1000, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);

  // Echo-based tones route through a delay and feedback node for a fuller sound.
  if (sound.effect === 'echo') {
    const delay = audioContext.createDelay();
    const feedback = audioContext.createGain();
    delay.delayTime.value = 0.16;
    feedback.gain.value = 0.25;
    oscillator.connect(gain).connect(delay);
    delay.connect(audioContext.destination);
    delay.connect(feedback).connect(delay);
  } else {
    oscillator.connect(gain).connect(audioContext.destination);
  }
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function stopRinging() {
  window.clearInterval(ringingInterval);
  ringingInterval = null;
  alarmDialog.hidden = true;
  document.body.style.overflow = '';
  if (navigator.vibrate) navigator.vibrate(0);
}

function triggerAlarm(alarm) {
  if (ringingInterval) return;
  activeAlarm = alarm;
  ringtoneNoteIndex = 0;
  dialogMessage.textContent = alarm.label ? `${alarm.label} alarm is ringing.` : "It's time for your alarm.";
  alarmDialog.hidden = false;
  document.body.style.overflow = 'hidden';
  audioContext?.resume();
  if (alarm.vibrate && navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 500]);
  playBeep();
  ringingInterval = window.setInterval(playBeep, 700);
  dismissAlarmButton.focus();
}

function renderAlarms() {
  alarmList.replaceChildren();
  alarms.forEach((alarm) => {
    const item = document.createElement('li');
    item.className = 'alarm-item';
    const detail = alarm.snoozeTime ? 'Snoozed' : alarm.daily ? 'Every day' : alarm.days.length ? alarm.days.map((day) => dayNames[day]).join(', ') : 'Once';
    item.innerHTML = `<div><span class="alarm-item-time">${displayAlarmTime(alarm.snoozeTime || alarm.time)}</span><span class="alarm-item-detail">${alarm.label || 'Alarm'} · ${detail}</span></div><button class="remove-alarm" type="button" data-id="${alarm.id}" aria-label="Remove ${alarm.label || 'alarm'}">Remove</button>`;
    alarmList.append(item);
  });
  clearAlarmButton.disabled = alarms.length === 0;
  const remaining = MAX_ALARMS - alarms.length;
  const addButton = document.querySelector('#set-alarm');
  addButton.disabled = remaining === 0;
  addButton.textContent = remaining === 0 ? '5 alarms added' : 'Add alarm';
  if (alarms.length === 0) alarmStatus.textContent = 'No alarms are set.';
}

function resetFormSettings() {
  alarmHourInput.value = '7';
  alarmMinuteInput.value = '00';
  alarmPeriodSelect.value = 'AM';
  alarmInput.value = '';
  alarmLabelInput.value = '';
  repeatDailyInput.checked = false;
  repeatDayInputs.forEach((input) => { input.checked = false; });
}

function dismissAlarm() {
  const alarm = activeAlarm;
  stopRinging();
  activeAlarm = null;
  if (alarm?.snoozeTime) delete alarm.snoozeTime;
  if (alarm && !alarm.daily && alarm.days.length === 0) {
    alarms = alarms.filter((item) => item.id !== alarm.id);
    alarmStatus.textContent = 'One-time alarm completed.';
    renderAlarms();
  }
}

function snoozeAlarm() {
  if (!activeAlarm) return;
  const snoozeMinutes = Number(snoozeMinutesSelect.value);
  const snoozeTime = new Date(Date.now() + snoozeMinutes * 60 * 1000);
  // Keep the original schedule so a daily alarm still rings tomorrow.
  activeAlarm.snoozeTime = `${String(snoozeTime.getHours()).padStart(2, '0')}:${String(snoozeTime.getMinutes()).padStart(2, '0')}`;
  stopRinging();
  activeAlarm = null;
  alarmStatus.textContent = `Alarm snoozed for ${snoozeMinutes} minutes.`;
  alarmStatus.classList.add('is-set');
  renderAlarms();
}

alarmForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const selectedTime = getSelectedAlarmTime();
  if (!selectedTime || alarms.length >= MAX_ALARMS) {
    alarmStatus.textContent = 'Enter an hour from 1–12 and minutes from 00–59.';
    return;
  }
  alarmInput.value = selectedTime;

  // Unlock audio during a click, which browser autoplay rules require.
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (AudioContextClass) {
    audioContext ??= new AudioContextClass();
    audioContext.resume();
  }

  const days = repeatDayInputs.filter((input) => input.checked).map((input) => Number(input.value));
  alarms.push({
    id: crypto.randomUUID?.() || String(Date.now()),
    time: selectedTime,
    label: alarmLabelInput.value.trim(),
    ringtone: ringtoneSelect.value,
    volume: Number(volumeInput.value),
    daily: repeatDailyInput.checked,
    days,
    vibrate: vibrateAlarmInput.checked
  });
  alarmStatus.textContent = `Alarm ${alarms.length} of ${MAX_ALARMS} set for ${displayAlarmTime(selectedTime)}.`;
  alarmStatus.classList.add('is-set');
  resetFormSettings();
  renderAlarms();
});

alarmList.addEventListener('click', (event) => {
  const removeButton = event.target.closest('.remove-alarm');
  if (!removeButton) return;
  alarms = alarms.filter((alarm) => alarm.id !== removeButton.dataset.id);
  alarmStatus.textContent = 'Alarm removed.';
  renderAlarms();
});

clearAlarmButton.addEventListener('click', () => {
  alarms = [];
  stopRinging();
  activeAlarm = null;
  renderAlarms();
});
dismissAlarmButton.addEventListener('click', dismissAlarm);
snoozeAlarmButton.addEventListener('click', snoozeAlarm);
volumeInput.addEventListener('input', () => { volumeValue.textContent = `${volumeInput.value}%`; });

updateClock();
window.setInterval(updateClock, 1000);
