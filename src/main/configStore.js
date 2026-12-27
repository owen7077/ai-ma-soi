'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  provider: 'gemini', // 'gemini' | 'openrouter' | 'demo'
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  geminiGeniusModel: '', // Optional model override for L_STYLE / SENKU_STYLE
  openrouterApiKey: '',
  openrouterModel: 'google/gemini-2.5-flash',
  openrouterGeniusModel: '', // Optional model override for L_STYLE / SENKU_STYLE
  openrouterBaseUrl: 'https://openrouter.ai/api/v1',
  turnDelayMs: 2200,
  showInnerThoughts: false, // false = collapsed by default (click to read), true = expand all
  revealRolesToGm: true,
  uiTheme: 'noir', // 'noir' | 'crimson' | 'slate'
  uiFontSize: 'md', // 'sm' | 'md' | 'lg'
  focusMode: false,
  cctvMode: false
};

class ConfigStore {
  constructor(userDataDir) {
    this.filePath = path.join(userDataDir, 'ai-ma-soi-config.json');
    this.config = { ...DEFAULT_CONFIG };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.config = { ...DEFAULT_CONFIG, ...parsed };
      }
    } catch (err) {
      console.error('[ConfigStore] Failed to load config:', err.message);
      this.config = { ...DEFAULT_CONFIG };
    }
    // Allow environment variables as fallback if key is empty
    if (!this.config.geminiApiKey && process.env.GEMINI_API_KEY) {
      this.config.geminiApiKey = process.env.GEMINI_API_KEY;
    }
    if (!this.config.openrouterApiKey && (process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY)) {
      this.config.openrouterApiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
    }
    if (this.config.openrouterBaseUrl === DEFAULT_CONFIG.openrouterBaseUrl && process.env.OPENAI_BASE_URL) {
      this.config.openrouterBaseUrl = process.env.OPENAI_BASE_URL;
    }
    return this.get();
  }

  get() {
    return { ...this.config };
  }

  save(partial) {
    this.config = { ...this.config, ...partial };
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (err) {
      console.error('[ConfigStore] Failed to save config:', err.message);
    }
    return this.get();
  }
}

module.exports = { ConfigStore, DEFAULT_CONFIG };
