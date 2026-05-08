import { STORAGE_KEYS } from '../utils/constants.js';

const defaultSettings = {
  volume: 0.65,
  shadows: true,
  showTouchControls: true,
};

const defaultProgress = {
  highScore: 0,
  highestLevel: 1,
  unlockedForms: ['human', 'speed', 'power', 'stealth'],
  upgrades: {},
};

export class SaveManager {
  loadSettings() {
    try {
      return { ...defaultSettings, ...JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || '{}') };
    } catch {
      return { ...defaultSettings };
    }
  }

  saveSettings(settings) {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }

  loadProgress() {
    try {
      return { ...defaultProgress, ...JSON.parse(localStorage.getItem(STORAGE_KEYS.progress) || '{}') };
    } catch {
      return { ...defaultProgress };
    }
  }

  saveProgress(progress) {
    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(progress));
  }

  pushScore(scoreEntry) {
    const scores = this.loadScores();
    scores.push(scoreEntry);
    scores.sort((a, b) => b.score - a.score);
    localStorage.setItem(STORAGE_KEYS.scores, JSON.stringify(scores.slice(0, 10)));
  }

  loadScores() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.scores) || '[]');
    } catch {
      return [];
    }
  }
}
