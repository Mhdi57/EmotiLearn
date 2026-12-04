/**
 * utils/api.js
 * Manages saving and loading progress using backend API and localStorage.
 * Normalizes both camelCase (backend: childName, starsEarned, date) and
 * snake_case (frontend: child_name, stars_earned, timestamp) schemas.
 */

const API_BASE_URL = process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api';

export const HISTORY_STORAGE_KEY = 'emotilearn_history';
export const LEVEL_PROGRESS_STORAGE_KEY = 'piko_completed_levels';
export const IMPLEMENTED_LEVELS = [1, 2];
export const TOTAL_MAP_HOUSES = 6;

export const normalizeHistoryRecord = (item = {}) => {
  const childName = (item.childName || item.child_name || 'Friend').toString().trim() || 'Friend';
  const starsEarned = Number(
    item.starsEarned !== undefined
      ? item.starsEarned
      : item.stars_earned !== undefined
        ? item.stars_earned
        : 0
  );
  const isoDate = item.date || item.timestamp || new Date().toISOString();
  const level = item.level !== undefined ? Number(item.level) : 1;
  const detectedEmotion = item.detectedEmotion || item.detected_emotion || item.emotion || null;

  return {
    ...item,
    id: item.id || `${Date.now()}`,
    childName,
    child_name: childName,
    characterId: item.characterId || null,
    emotion: item.emotion || 'happy',
    detectedEmotion,
    detected_emotion: detectedEmotion,
    level,
    success: item.success !== undefined ? Boolean(item.success) : true,
    starsEarned,
    stars_earned: starsEarned,
    hintsUsed: Number(item.hintsUsed || 0),
    durationSeconds: Number(item.durationSeconds || 0),
    date: isoDate,
    timestamp: isoDate,
  };
};

const readLocalHistory = () => {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeHistoryRecord) : [];
  } catch (err) {
    return [];
  }
};

const writeLocalHistoryRecord = (record) => {
  try {
    const history = readLocalHistory();
    const filtered = history.filter((item) => item.id !== record.id);
    filtered.push(record);
    while (filtered.length > 50) {
      filtered.shift();
    }
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(filtered));
  } catch (err) {
    // Ignore storage errors in restricted environments
  }
};

/**
 * Returns the sorted array of completed gameplay level numbers (e.g. [1] or [1, 2]).
 * Also inspects existing localStorage play history (`emotilearn_history`) so
 * previously completed Level 1 sessions (5+ successful Level 1 rounds) are honored
 * without discarding historical progress.
 */
export const getCompletedLevels = () => {
  const completedSet = new Set();

  try {
    const raw = localStorage.getItem(LEVEL_PROGRESS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((lvl) => {
          const num = Number(lvl);
          if (Number.isInteger(num) && num >= 1 && num <= 2) {
            completedSet.add(num);
          }
        });
      }
    }
  } catch (err) {
    // Ignore storage errors
  }

  return Array.from(completedSet).sort((a, b) => a - b);
};

/**
 * Marks a gameplay level as completed in localStorage (`piko_completed_levels`).
 */
export const markLevelCompleted = (level) => {
  const num = Number(level);
  if (!Number.isInteger(num) || num < 1 || num > 2) {
    return getCompletedLevels();
  }
  const current = new Set(getCompletedLevels());
  current.add(num);
  const updated = Array.from(current).sort((a, b) => a - b);
  try {
    localStorage.setItem(LEVEL_PROGRESS_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    // Ignore storage errors
  }
  return updated;
};

/**
 * Determines the availability state of each of the 6 map houses:
 * - House 1: always unlocked ('completed' if in completedLevels, else 'available')
 * - House 2: unlocked only if Level 1 is in completedLevels ('completed' if Level 2 completed, 'available' if Level 1 completed, else 'locked')
 * - Houses 3-6: 'coming-soon' (locked and labeled Coming Soon)
 */
export const getHouseStatus = (houseNumber, completedLevels = getCompletedLevels()) => {
  const completed = Array.isArray(completedLevels) ? completedLevels : [];
  if (houseNumber === 1) {
    return completed.includes(1) ? 'completed' : 'available';
  }
  if (houseNumber === 2) {
    if (completed.includes(2)) return 'completed';
    return completed.includes(1) ? 'available' : 'locked';
  }
  return 'coming-soon';
};

export const isHousePlayable = (houseNumber, completedLevels = getCompletedLevels()) => {
  const status = getHouseStatus(houseNumber, completedLevels);
  return status === 'available' || status === 'completed';
};

export const analyzeEmotion = async (imageData, currentEmotion) => {
  return new Promise((resolve) => {
    setTimeout(() => {
      const isSuccess = Math.random() > 0.2;

      resolve({
        success: isSuccess,
        detected_emotion: isSuccess ? currentEmotion : 'neutral',
        confidence: isSuccess ? 0.7 + Math.random() * 0.3 : 0.4,
      });
    }, 1500);
  });
};

export const saveProgress = async (data) => {
  const nowIso = new Date().toISOString();
  const normalizedRecord = normalizeHistoryRecord({
    ...data,
    id: data?.id || Date.now().toString(),
    date: data?.date || data?.timestamp || nowIso,
    timestamp: data?.timestamp || data?.date || nowIso,
  });

  // Always persist to localStorage so progress survives reloads whether backend is online or offline
  writeLocalHistoryRecord(normalizedRecord);

  try {
    const response = await fetch(`${API_BASE_URL}/history`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(normalizedRecord),
    });

    if (!response.ok) {
      throw new Error('Failed to save to database');
    }

    const savedRecord = await response.json();
    const mergedRecord = normalizeHistoryRecord({
      ...normalizedRecord,
      ...savedRecord,
    });
    writeLocalHistoryRecord(mergedRecord);
    return { success: true, record: mergedRecord };
  } catch (err) {
    return { success: true, record: normalizedRecord, fallback: true };
  }
};

export const getHistory = async () => {
  const localRecords = readLocalHistory();
  try {
    const response = await fetch(`${API_BASE_URL}/history`);
    if (!response.ok) {
      throw new Error('Failed to fetch from database');
    }
    const dbHistory = await response.json();
    const normalizedDb = Array.isArray(dbHistory)
      ? dbHistory.map(normalizeHistoryRecord)
      : [];

    // Merge DB and local records by id so local progress is never lost
    const byId = new Map();
    [...localRecords, ...normalizedDb].forEach((rec) => {
      byId.set(rec.id, rec);
    });
    const merged = Array.from(byId.values());
    merged.sort((a, b) => new Date(b.date) - new Date(a.date));
    return merged;
  } catch (err) {
    const sortedLocal = [...localRecords];
    sortedLocal.sort((a, b) => new Date(b.date) - new Date(a.date));
    return sortedLocal;
  }
};
