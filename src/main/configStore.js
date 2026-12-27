'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  allowWitchSelfHeal: true,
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
  constructor(userDataDir, storage = null) {
    this.storage = storage;
    this.sealed = {};
    this.keyNames = ['geminiApiKey', 'openrouterApiKey'];
    this.filePath = path.join(userDataDir, 'ai-ma-soi-config.json');
    this.config = { ...DEFAULT_CONFIG };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        const { encryptedKeys = {}, ...settings } = parsed;
        this.sealed = encryptedKeys;
        this.config = { ...DEFAULT_CONFIG, ...settings };
        const legacy = this.keyNames.some(key => settings[key]);
        for (const key of this.keyNames) {
          if (!this.sealed[key] || !this.canSeal()) continue;
          try {
            this.config[key] = this.storage.decryptString(Buffer.from(this.sealed[key], 'base64'));
          } catch {
            console.warn('Không thể mở khóa API đã lưu:', key);
          }
        }
        if (legacy && this.canSeal()) {
          try { this.save(settings); }
          catch { console.warn('Không thể chuyển khóa API cũ sang kho bảo mật.'); }
        }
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

  canSeal() {
    return Boolean(this.storage?.isEncryptionAvailable() &&
      (process.platform !== 'linux' || this.storage.getSelectedStorageBackend() !== 'basic_text'));
  }

  get() {
    return { ...this.config, secureStorageAvailable: this.canSeal() };
  }

  save(partial) {
    const updated = { ...this.config, ...partial };
    const sealed = { ...this.sealed };
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const settings = { ...updated };
      delete settings.secureStorageAvailable;
      for (const key of this.keyNames) {
        delete settings[key];
        if (!Object.hasOwn(partial, key)) continue;
        const value = partial[key];
        if (!value && this.config[key]) delete sealed[key];
        else if (value && this.canSeal()) sealed[key] = this.storage.encryptString(value).toString('base64');
      }
      const temp = this.filePath + '.tmp';
      fs.writeFileSync(temp, JSON.stringify({ ...settings, encryptedKeys: sealed }, null, 2), { mode: 0o600 });
      fs.renameSync(temp, this.filePath);
      this.sealed = sealed;
      this.config = updated;
    } catch (err) {
      throw new Error('Không thể lưu cấu hình an toàn.', { cause: err });
    }
    return this.get();
  }
}

module.exports = { ConfigStore, DEFAULT_CONFIG };
