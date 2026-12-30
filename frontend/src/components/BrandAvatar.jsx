import React from 'react';
import { AtSign, Briefcase, KeyRound, Mail, ShoppingBag } from 'lucide-react';

const BRAND_STYLES = [
  {
    match: ['instagram'],
    text: 'IG',
    gradient: 'from-[#F58529] via-[#DD2A7B] to-[#8134AF]',
    textColor: 'text-white'
  },
  {
    match: ['facebook'],
    text: 'f',
    gradient: 'from-[#1877F2] to-[#0C5DC7]',
    textColor: 'text-white'
  },
  {
    match: ['gmail', 'google'],
    text: 'M',
    gradient: 'from-[#EA4335] to-[#C5221F]',
    textColor: 'text-white'
  },
  {
    match: ['github'],
    text: 'GH',
    gradient: 'from-[#334155] to-[#0F172A]',
    textColor: 'text-[#F4F7FF]'
  },
  {
    match: ['flipkart'],
    text: 'F',
    gradient: 'from-[#2874F0] to-[#1652B8]',
    textColor: 'text-[#FFE500]'
  },
  {
    match: ['amazon'],
    text: 'a',
    gradient: 'from-[#FF9900] to-[#E67E00]',
    textColor: 'text-[#05070F]'
  },
  {
    match: ['netflix'],
    text: 'N',
    gradient: 'from-[#E50914] to-[#99060D]',
    textColor: 'text-white'
  },
  {
    match: ['whatsapp'],
    text: 'WA',
    gradient: 'from-[#25D366] to-[#128C7E]',
    textColor: 'text-white'
  },
  {
    match: ['youtube'],
    text: '▶',
    gradient: 'from-[#FF0000] to-[#B91C1C]',
    textColor: 'text-white'
  },
  {
    match: ['spotify'],
    text: 'S',
    gradient: 'from-[#1DB954] to-[#15803D]',
    textColor: 'text-[#05070F]'
  },
  {
    match: ['discord'],
    text: 'D',
    gradient: 'from-[#5865F2] to-[#4338CA]',
    textColor: 'text-white'
  }
];

const CATEGORY_CONFIG = {
  Gmail: { icon: Mail, cls: 'from-[#FB7185]/25 to-[#FB7185]/10 text-[#FB7185] border-[#FB7185]/35' },
  Social: { icon: AtSign, cls: 'from-[#8B5CF6]/25 to-[#38BDF8]/10 text-[#A78BFA] border-[#8B5CF6]/35' },
  Shopping: { icon: ShoppingBag, cls: 'from-[#FBBF24]/25 to-[#FBBF24]/10 text-[#FBBF24] border-[#FBBF24]/35' },
  Work: { icon: Briefcase, cls: 'from-[#38BDF8]/25 to-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/35' },
  Other: { icon: KeyRound, cls: 'from-[#2EE59D]/25 to-[#38BDF8]/10 text-[#2EE59D] border-[#2EE59D]/35' }
};

export function BrandAvatar({ appName = '', category = 'Other', size = 'md' }) {
  const name = appName.trim().toLowerCase();
  const sizeCls = size === 'lg' ? 'w-12 h-12 rounded-2xl text-lg' : 'w-11 h-11 rounded-[15px] text-sm';

  const brand = BRAND_STYLES.find((b) => b.match.some((kw) => name.includes(kw)));
  if (brand) {
    return (
      <div
        className={`${sizeCls} bg-gradient-to-br ${brand.gradient} ${brand.textColor} font-display font-extrabold flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(0,0,0,0.4)] ring-1 ring-white/15 select-none`}
      >
        {brand.text}
      </div>
    );
  }

  const cfg = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.Other;
  const IconComp = cfg.icon;
  return (
    <div
      className={`${sizeCls} bg-gradient-to-br ${cfg.cls} border flex items-center justify-center shrink-0 shadow-inner`}
    >
      <IconComp className="w-5 h-5" />
    </div>
  );
}
