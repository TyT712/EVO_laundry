import { BedDouble, Layers, Shirt, Sparkles, WashingMachine, Wind, Zap } from 'lucide-react';

function lineIcon(path) {
  return function ServiceLineIcon(props) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" {...props}><path d={path} /></svg>;
  };
}

const Iron = lineIcon('M3 19h18l-2-7h-7a9 9 0 0 0-9 7Zm7-10V6h7l2 6M4 16h16');
const WashDry = lineIcon('M14 21H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v5M3 7h15M6 5h.1M14 14a4 4 0 1 1-4-4m-4 4c2-2 4 2 6 0m7-4 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z');
const BeddingWash = lineIcon('M3 20V9m18 11v-6a3 3 0 0 0-3-3h-5m-5 0H3m0 4h18M12 3c1 2 3 3.4 3 5a3 3 0 0 1-6 0c0-1.6 2-3 3-5Z');
const BeddingDry = lineIcon('M3 21V11m18 10v-5a3 3 0 0 0-3-3H7v4m-4 0h18M7 8h10a2 2 0 1 0-2-2M3 5h7a1.5 1.5 0 1 0-1.5-1.5');
const Quilt = lineIcon('M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm5 0v14m6-14v14M3 12h18');
const BeddingExpress = lineIcon('M3 21V10m18 11v-5a3 3 0 0 0-3-3h-2m-8 0H3m0 4h18M13 2l-5 6h4l-1 5 5-6h-4Z');
const DressShirt = lineIcon('m8 3-4 3-2 6 4 2 1-3v10h10V11l1 3 4-2-2-6-4-3H8Zm0 0 1 5 3-2 3 2 1-5m-4 3v15');
const Blazer = lineIcon('m8 3-5 3-1 14 4 1 1-8v8h10v-8l1 8 4-1-1-14-5-3H8Zm0 0 4 9 4-9m-8 0-2 6 6 8v4m4-18 2 6-6 8');
const Trousers = lineIcon('M6 3h12l2 18h-6l-2-11-2 11H4L6 3Zm0 4h12m-6 0v3');
const Shorts = lineIcon('M6 5h12l3 13h-7l-2-6-2 6H3L6 5Zm-1 4h14m-7 0v3');

const groupIcons = { 'Áo quần': Shirt, 'Chăn ga': BedDouble, 'Là hơi': Iron };
const serviceIcons = {
  DV_AQ_GIAT: WashingMachine,
  DV_AQ_SAY: Wind,
  DV_AQ_GS: WashDry,
  DV_AQ_NHANH: Zap,
  DV_CG_GIAT: BeddingWash,
  DV_CG_SAY: BeddingDry,
  DV_CG_GS_MONG: Layers,
  DV_CG_GS_DAY: Quilt,
  DV_CG_NHANH: BeddingExpress,
  DV_LH_SOMI: DressShirt,
  DV_LH_PHONG: Shirt,
  DV_LH_VEST: Blazer,
  DV_LH_QUAN: Trousers,
  DV_LH_SHORT: Shorts,
};

export function isExpressService(service) {
  return /_NHANH$/i.test(service.MaDichVu) || /\bnhanh\b|<\s*4\s*h/i.test(service.TenDichVu);
}

export function ServiceGroupIcon({ group, ...props }) {
  const Icon = groupIcons[group] || Sparkles;
  return <Icon aria-hidden="true" {...props} />;
}

export function ServiceIcon({ service, ...props }) {
  const { MaDichVu, NhomDichVu, TenDichVu } = service;
  const name = (TenDichVu || '').toLowerCase().normalize('NFC');
  let Icon = serviceIcons[MaDichVu];

  if (!Icon && isExpressService(service)) Icon = NhomDichVu === 'Chăn ga' ? BeddingExpress : Zap;
  if (!Icon && NhomDichVu === 'Là hơi') {
    if (/sơ mi/.test(name)) Icon = DressShirt;
    else if (/phông|thun/.test(name)) Icon = Shirt;
    else if (/short/.test(name)) Icon = Shorts;
    else if (/quần/.test(name)) Icon = Trousers;
    else if (/vest|khoác/.test(name)) Icon = Blazer;
  }
  if (!Icon && NhomDichVu === 'Chăn ga') {
    if (/mỏng/.test(name)) Icon = Layers;
    else if (/dày|bông/.test(name)) Icon = Quilt;
    else if (/giặt/.test(name) && /sấy/.test(name)) Icon = Quilt;
    else if (/sấy/.test(name)) Icon = BeddingDry;
    else if (/giặt/.test(name)) Icon = BeddingWash;
  }
  if (!Icon && NhomDichVu !== 'Là hơi') {
    if (/giặt/.test(name) && /sấy/.test(name)) Icon = WashDry;
    else if (/sấy/.test(name)) Icon = Wind;
    else if (/giặt/.test(name)) Icon = WashingMachine;
  }
  return Icon ? <Icon aria-hidden="true" {...props} /> : <ServiceGroupIcon group={NhomDichVu} {...props} />;
}
