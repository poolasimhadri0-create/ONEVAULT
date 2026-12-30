export const VAULT_TOKENS = {
  colors: {
    voidBg: '#05070F',
    surface: 'rgba(15, 22, 41, 0.78)',
    emerald: '#2EE59D',
    emeraldDark: '#05261A',
    cyan: '#38BDF8',
    violet: '#8B5CF6',
    coral: '#FB7185',
    amber: '#FBBF24',
    textPrimary: '#F4F7FF',
    textMuted: '#94A3B8'
  },
  fonts: {
    display: "'Sora', ui-sans-serif, sans-serif",
    sans: "'Inter', ui-sans-serif, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace"
  },
  radii: {
    card: '22px',
    hero: '26px',
    dock: '24px'
  }
};

export const PREVIEW_SAMPLE_META = {
  mainGmail: 'arjun.k@gmail.com',
  phoneNumber: '+919876543210'
};

// Realistic non-banking preview accounts (Banking strictly excluded)
const NOW = Date.now();
const DAY = 24 * 60 * 60 * 1000;

export const PREVIEW_FAKE_ACCOUNTS = [
  {
    id: 'preview-insta',
    appName: 'Instagram',
    category: 'Social',
    gmail: 'arjun.k@gmail.com',
    username: '@arjun.creates',
    password: 'Sample#Preview92',
    notes: 'instagram.com',
    createdAtMillis: NOW - 12 * DAY,
    updatedAtMillis: NOW - 4 * DAY,
    history: []
  },
  {
    id: 'preview-gmail',
    appName: 'Gmail Work',
    category: 'Gmail',
    gmail: 'arjun.studio@gmail.com',
    username: 'arjun.studio@gmail.com',
    password: 'Cloud!Lotus441',
    notes: 'mail.google.com',
    createdAtMillis: NOW - 52 * DAY,
    updatedAtMillis: NOW - 38 * DAY,
    history: []
  },
  {
    id: 'preview-github',
    appName: 'GitHub',
    category: 'Work',
    gmail: 'arjun.k@gmail.com',
    username: 'arjun-dev',
    password: 'Orbit#782Matrix',
    notes: 'github.com',
    createdAtMillis: NOW - 20 * DAY,
    updatedAtMillis: NOW - 2 * DAY,
    history: []
  },
  {
    id: 'preview-flipkart',
    appName: 'Flipkart',
    category: 'Shopping',
    gmail: 'arjun.shop@gmail.com',
    username: '9876543210',
    password: 'Mango-River-418!',
    notes: 'flipkart.com',
    createdAtMillis: NOW - 70 * DAY,
    updatedAtMillis: NOW - 44 * DAY,
    history: []
  },
  {
    id: 'preview-netflix',
    appName: 'Netflix',
    category: 'Other',
    gmail: 'arjun.shop@gmail.com',
    username: 'arjun.shop@gmail.com',
    password: 'Cinema#Pass29',
    notes: 'netflix.com',
    createdAtMillis: NOW - 15 * DAY,
    updatedAtMillis: NOW - 8 * DAY,
    history: []
  },
  {
    id: 'preview-facebook',
    appName: 'Facebook',
    category: 'Social',
    gmail: 'arjun.k@gmail.com',
    username: 'arjun.k@gmail.com',
    password: 'Social!Guard88',
    notes: 'facebook.com',
    createdAtMillis: NOW - 60 * DAY,
    updatedAtMillis: NOW - 33 * DAY,
    history: []
  }
];
