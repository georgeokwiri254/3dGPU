// Business rules (pure, no DOM): real competitors and market share, executives, AI model releases,
// data centre power, and the upgradable sub-systems inside every section. Mirrors the CPU vs GPU game.
import type { Game, Item, Key, Track } from './game.ts';
import type { Decision } from './execs.ts';
import { book, year } from './finance.ts';
import { fxMul } from './missions.ts';
import { lithoTier, machines, outMul, STATIONS, UPGRADES, SELLABLE, synergy } from './game.ts';

// ---------------------------------------------------------------- market: real companies
export type Seg = Item | 'compute' | 'ai';
export interface Rival { co: string; product: string; brand: number; price: number; q: number; mkt: number }
const R = (co: string, product: string, brand: number, price: number, q: number, mkt: number): Rival => ({ co, product, brand, price, q, mkt });
/** Real rivals in each market. price = their price vs the base price, q = product quality (1 = market average), mkt = marketing push 0-1. */
export const RIVALS: Partial<Record<Seg, Rival[]>> = {
  mask: [R('Photronics', 'Merchant photomasks', 60, 1, 1, 0.3), R('Toppan', 'Photomasks', 65, 1.05, 1.05, 0.3), R('DNP', 'Photomasks', 62, 1, 1, 0.3)],
  pwafer: [R('TSMC', 'N3 / N2 wafers', 98, 1.25, 1.25, 0.4), R('Samsung Foundry', 'SF3 GAA wafers', 70, 0.9, 0.95, 0.5), R('Intel Foundry', '18A wafers', 60, 0.85, 0.9, 0.5)],
  chip: [R('NVIDIA', 'Blackwell B200 GPU', 96, 1.35, 1.25, 0.8), R('AMD', 'Instinct MI355X', 72, 1, 1.05, 0.6), R('Intel', 'Gaudi 3', 55, 0.8, 0.8, 0.5)],
  card: [R('NVIDIA', 'GeForce RTX 5090', 95, 1.4, 1.25, 0.8), R('AMD', 'Radeon RX 9070 XT', 72, 0.95, 1, 0.6), R('Intel', 'Arc B580', 50, 0.75, 0.8, 0.5)],
  cpu: [R('AMD', 'Ryzen 9 9950X3D', 84, 1.05, 1.15, 0.7), R('Intel', 'Core Ultra 9 285K', 80, 1, 1, 0.8), R('Qualcomm', 'Snapdragon X Elite', 62, 0.95, 0.9, 0.6), R('Apple', 'M4 Max (in Macs)', 93, 1.3, 1.2, 0.9)],
  soc: [R('Apple', 'A18 Pro', 95, 1.4, 1.2, 0.9), R('Qualcomm', 'Snapdragon 8 Elite', 86, 1.1, 1.1, 0.8), R('MediaTek', 'Dimensity 9400', 66, 0.85, 1, 0.5), R('Samsung', 'Exynos 2500', 60, 0.9, 0.9, 0.6)],
  mcu: [R('STMicroelectronics', 'STM32', 86, 0.95, 1.05, 0.5), R('Texas Instruments', 'MSP430 / C2000', 76, 1, 1, 0.4), R('Microchip', 'PIC / AVR', 72, 0.9, 0.95, 0.4), R('NXP', 'i.MX RT', 72, 1.05, 1.05, 0.4)],
  mobo: [R('ASUS', 'ROG Maximus', 88, 1.2, 1.1, 0.8), R('MSI', 'MEG Godlike', 78, 1.05, 1.05, 0.7), R('Gigabyte', 'AORUS Master', 75, 1, 1, 0.6), R('ASRock', 'Taichi', 62, 0.85, 0.95, 0.4)],
  pc: [R('Dell', 'Alienware Aurora', 80, 1.15, 1, 0.8), R('HP', 'OMEN 45L', 70, 1, 0.95, 0.7), R('Lenovo', 'Legion Tower 7i', 74, 0.95, 1, 0.7), R('ASUS', 'ROG Strix G16', 78, 1.1, 1.05, 0.7)],
  humanoid: [R('Tesla', 'Optimus Gen 3', 86, 1, 1, 0.9), R('Figure', 'Figure 03', 70, 1.2, 1.05, 0.6), R('Boston Dynamics', 'Atlas (electric)', 80, 1.5, 1.15, 0.5), R('Unitree', 'G1', 60, 0.5, 0.8, 0.4), R('Agility', 'Digit', 62, 1.1, 0.95, 0.4)],
  qpu: [R('IBM', 'Quantum System Two (Heron)', 88, 1.1, 1.05, 0.7), R('Google Quantum AI', 'Willow', 86, 1.3, 1.15, 0.4), R('IonQ', 'Tempo (trapped ions)', 66, 0.9, 1, 0.6), R('Quantinuum', 'Helios (trapped ions)', 72, 1.2, 1.1, 0.5), R('Rigetti', 'Ankaa-3', 50, 0.7, 0.85, 0.4)],
  glasses: [R('Meta', 'Ray-Ban Display', 88, 0.9, 1, 0.9), R('Apple', 'Vision Pro', 95, 1.6, 1.15, 0.8), R('XREAL', 'One Pro', 60, 0.6, 0.85, 0.5), R('Snap', 'Spectacles', 58, 1, 0.9, 0.5)],
  switch: [R('NVIDIA', 'Spectrum-X / Quantum InfiniBand', 95, 1.3, 1.2, 0.7), R('Broadcom', 'Tomahawk 6 switches', 85, 1, 1.15, 0.5), R('Cisco', 'Nexus 9000', 88, 1.2, 1.05, 0.8), R('Arista', '7800R4', 82, 1.1, 1.1, 0.6)],
  carai: [R('NVIDIA', 'DRIVE Thor', 92, 1.2, 1.15, 0.6), R('Mobileye', 'EyeQ6', 78, 0.8, 1, 0.6), R('Qualcomm', 'Snapdragon Ride Flex', 84, 1, 1.05, 0.7), R('Tesla', 'AI5 (in-house)', 88, 0.9, 1.1, 0.4), R('Horizon Robotics', 'Journey 6', 60, 0.6, 0.95, 0.5)],
  app: [R('Microsoft', 'Copilot & Azure AI', 97, 1.2, 1.1, 0.9), R('Salesforce', 'Agentforce', 88, 1.2, 1, 0.8), R('Palantir', 'AIP', 80, 1.4, 1.1, 0.6), R('ServiceNow', 'Now Assist', 78, 1.1, 1, 0.6)],
  gamepass: [R('NVIDIA', 'GeForce NOW', 90, 1, 1.15, 0.6), R('Microsoft', 'Xbox Cloud Gaming', 92, 0.9, 1.05, 0.8), R('Sony', 'PlayStation Plus Premium', 90, 1.1, 1, 0.7), R('Amazon', 'Luna', 75, 0.8, 0.9, 0.5), R('Boosteroid', 'Boosteroid', 50, 0.6, 0.95, 0.3)],
  dram: [R('SK hynix', 'HBM3E 12-high', 85, 1.2, 1.2, 0.5), R('Samsung', 'HBM3E / DDR5', 90, 1, 1.05, 0.7), R('Micron', 'HBM3E', 80, 1.1, 1.1, 0.6), R('CXMT', 'DDR5', 50, 0.7, 0.85, 0.3)],
  tool: [R('ASML', 'EUV scanners', 95, 1.5, 1.3, 0.4), R('Applied Materials', 'Deposition & etch', 88, 1, 1.1, 0.6), R('Lam Research', 'Etch tools', 85, 1, 1.1, 0.5), R('Tokyo Electron', 'Coaters & etch', 82, 0.95, 1.05, 0.5), R('KLA', 'Inspection & metrology', 84, 1.2, 1.15, 0.4)],
  edalic: [R('Synopsys', 'Fusion Compiler, VCS', 92, 1.2, 1.2, 0.6), R('Cadence', 'Innovus, Palladium', 90, 1.2, 1.15, 0.6), R('Siemens EDA', 'Calibre, Questa', 80, 1, 1.05, 0.5)],
  game: [R('Tencent', 'Honor of Kings', 85, 0.8, 1, 0.8), R('Sony', 'PlayStation Studios', 92, 1.2, 1.15, 0.8), R('Microsoft', 'Xbox & Activision', 90, 1.1, 1.05, 0.9), R('Nintendo', 'Switch 2 games', 94, 1.1, 1.15, 0.7), R('EA', 'EA Sports FC', 82, 1, 1, 0.8)],
  engine: [R('SpaceX', 'Raptor 3', 95, 0.8, 1.3, 0.6), R('Blue Origin', 'BE-4', 80, 1.1, 1.05, 0.5), R('L3Harris (Aerojet Rocketdyne)', 'RS-25 / RL10', 85, 1.5, 1, 0.5), R('Rocket Lab', 'Archimedes', 70, 0.9, 1, 0.5)],
  booster: [R('SpaceX', 'Falcon 9 / Starship', 97, 0.7, 1.3, 0.8), R('Rocket Lab', 'Neutron', 72, 0.9, 1, 0.5), R('Blue Origin', 'New Glenn', 78, 1, 1.05, 0.5), R('ULA', 'Vulcan Centaur', 75, 1.4, 0.95, 0.5), R('Arianespace', 'Ariane 6', 70, 1.3, 0.9, 0.5), R('CASC', 'Long March', 65, 0.8, 0.9, 0.4)],
  sat: [R('SpaceX', 'Starlink V3', 92, 0.7, 1.2, 0.5), R('Airbus Defence & Space', 'OneSat', 80, 1.2, 1, 0.5), R('Thales Alenia Space', 'Telecom satellites', 75, 1.1, 1, 0.5), R('Lockheed Martin', 'LM 2100', 82, 1.4, 1.05, 0.5), R('Planet Labs', 'Pelican imagers', 60, 0.8, 0.95, 0.4)],
  satnet: [R('SpaceX', 'Starlink', 96, 1, 1.2, 0.8), R('Amazon', 'Project Kuiper', 82, 0.9, 1, 0.7), R('Eutelsat OneWeb', 'OneWeb', 65, 1.1, 0.95, 0.5), R('Viasat', 'ViaSat-3', 60, 1.2, 0.85, 0.5), R('AST SpaceMobile', 'Direct-to-phone', 55, 1, 0.95, 0.5)],
  implant: [R('Neuralink', 'N1 Telepathy', 88, 1.2, 1.2, 0.7), R('Synchron', 'Stentrode', 75, 1, 1.05, 0.5), R('Blackrock Neurotech', 'Utah array', 70, 1.1, 1, 0.4), R('Precision Neuroscience', 'Layer 7', 65, 1, 1.05, 0.4)],
  bionic: [R('Össur', 'Proprio & i-Limb', 85, 1.1, 1.1, 0.6), R('Ottobock', 'Genium & bebionic', 88, 1.2, 1.1, 0.6), R('Ekso Bionics', 'EksoNR exoskeleton', 65, 1, 1, 0.4), R('Open Bionics', 'Hero Arm', 60, 0.6, 1, 0.5), R('Sarcos', 'Guardian XO', 55, 1.3, 1, 0.3)],
  cyber: [R('Microsoft', 'Defender & Sentinel', 92, 0.9, 1, 0.8), R('Palo Alto Networks', 'Cortex & Prisma', 90, 1.2, 1.1, 0.8), R('CrowdStrike', 'Falcon', 88, 1.2, 1.1, 0.8), R('Fortinet', 'FortiGate', 82, 0.9, 1, 0.7), R('Zscaler', 'Zero Trust Exchange', 78, 1.1, 1.05, 0.6)],
  drug: [R('Amgen', 'Biologics', 88, 1.2, 1.05, 0.7), R('Gilead', 'Antivirals', 85, 1.2, 1, 0.7), R('Vertex', 'Cystic fibrosis drugs', 82, 1.5, 1.15, 0.5), R('Regeneron', 'Antibodies', 84, 1.3, 1.1, 0.6), R('Moderna', 'mRNA medicines', 78, 1, 1.05, 0.7), R('Isomorphic Labs', 'AlphaFold drugs', 60, 1, 1.2, 0.3)],
  phone: [R('Apple', 'iPhone 17 Pro', 97, 1.4, 1.2, 0.9), R('Samsung', 'Galaxy S25 Ultra', 90, 1.1, 1.1, 0.9), R('Google', 'Pixel 10', 78, 1, 1.05, 0.6), R('Xiaomi', 'Xiaomi 15', 75, 0.6, 0.95, 0.7), R('Huawei', 'Pura 80', 72, 0.9, 1, 0.6)],
  laptop: [R('Apple', 'MacBook Pro M5', 95, 1.5, 1.2, 0.8), R('Lenovo', 'ThinkPad & Legion', 85, 1, 1, 0.8), R('HP', 'OmniBook & OMEN', 80, 0.95, 0.95, 0.8), R('Dell', 'XPS & Alienware', 82, 1.1, 1, 0.7), R('ASUS', 'ROG Zephyrus', 75, 1.05, 1.05, 0.6)],
  drone: [R('DJI', 'Mavic 4 & Agras', 95, 1, 1.2, 0.8), R('Skydio', 'X10', 70, 1.5, 1.1, 0.5), R('Autel Robotics', 'EVO Max', 60, 0.8, 1, 0.5), R('Parrot', 'Anafi', 55, 1.1, 0.95, 0.4), R('Zipline', 'Delivery drones', 65, 1.2, 1.05, 0.4)],
  rack: [R('NVIDIA', 'GB300 NVL72', 98, 1.3, 1.25, 0.8), R('Dell', 'PowerEdge XE', 85, 1, 1.05, 0.8), R('HPE', 'Cray supercomputers', 82, 1.1, 1.05, 0.6), R('Supermicro', 'AI SuperClusters', 78, 0.9, 1, 0.7), R('Foxconn', 'Rack assembly', 60, 0.75, 0.95, 0.3)],
  solar: [R('LONGi', 'Hi-MO 9', 85, 0.9, 1.1, 0.6), R('JinkoSolar', 'Tiger Neo', 84, 0.85, 1.05, 0.6), R('Trina Solar', 'Vertex N', 80, 0.85, 1, 0.6), R('First Solar', 'Series 7 thin film', 75, 1.1, 1, 0.5), R('Canadian Solar', 'TOPBiHiKu', 70, 0.9, 0.95, 0.5)],
  battery: [R('CATL', 'Qilin & Shenxing', 95, 0.95, 1.15, 0.6), R('BYD', 'Blade battery', 90, 0.9, 1.1, 0.7), R('Tesla', 'Megapack & 4680', 88, 1.1, 1.05, 0.7), R('LG Energy Solution', 'EV cells', 82, 1, 1, 0.6), R('Panasonic', 'Cylindrical cells', 80, 1.05, 1.05, 0.5)],
  smr: [R('GE Vernova Hitachi', 'BWRX-300', 80, 1, 1.05, 0.5), R('NuScale', 'VOYGR', 70, 1.2, 1, 0.5), R('TerraPower', 'Natrium', 75, 1.2, 1.1, 0.5), R('Rolls-Royce SMR', 'SMR 470 MW', 72, 1.1, 1, 0.4), R('X-energy', 'Xe-100', 62, 1.1, 1, 0.3), R('Kairos Power', 'Hermes', 60, 1, 1.05, 0.3)],
  ride: [R('Waymo', 'Waymo One', 92, 1.1, 1.2, 0.7), R('Tesla', 'Robotaxi', 85, 0.8, 1, 0.9), R('Baidu', 'Apollo Go', 80, 0.6, 1, 0.6), R('Zoox', 'Zoox robotaxi', 65, 1, 1, 0.4), R('Pony.ai', 'PonyPilot', 62, 0.7, 0.95, 0.4)],
  compute: [R('AWS', 'EC2 P6 (B200)', 95, 1.2, 1, 0.8), R('Microsoft Azure', 'ND GB200 v6', 90, 1.15, 1, 0.8), R('Google Cloud', 'A4 VMs + TPUs', 86, 1.1, 1.05, 0.7), R('CoreWeave', 'GB200 NVL72 cloud', 70, 0.9, 1.05, 0.5), R('Oracle', 'OCI Supercluster', 66, 0.85, 1, 0.5)],
  ai: [R('OpenAI', 'GPT-5', 97, 1.2, 1.05, 0.9), R('Google', 'Gemini 2.5 Pro', 92, 1, 1.03, 0.8), R('Anthropic', 'Claude Opus', 90, 1.2, 1.05, 0.6), R('xAI', 'Grok 4', 75, 1, 1, 0.7), R('DeepSeek', 'DeepSeek-R1 (open)', 70, 0.3, 0.95, 0.3), R('Meta', 'Llama 4 (open)', 80, 0.3, 0.92, 0.5)],
};
/** Markets you are in: every product you can make, cloud rental once the data centre is open, the API once you have a closed model. */
export const activeSegs = (g: Game): Seg[] => [
  ...SELLABLE.filter(it => Object.values(STATIONS).some(s => s.makes === it && s.zone <= g.zone)),
  ...(g.zone >= STATIONS.dc.zone ? ['compute' as Seg] : []),
  ...(g.biz.models.some(m => !m.open) ? ['ai' as Seg] : []),
];
export const SEG_NAME: Record<'compute' | 'ai', string> = { compute: 'Cloud GPU rental', ai: 'AI model API' };
/** Logo files in public/assets/logos (real logos are trademarks of their owners, shown to name the rival). Others get a text badge. */
export const LOGO: Record<string, string> = {
  NVIDIA: 'NVDA', AMD: 'AMD', Intel: 'INTC', 'Intel Foundry': 'INTC', Apple: 'AAPL', Qualcomm: 'QCOM', MediaTek: 'MTK', Samsung: 'SSNLF', 'Samsung Foundry': 'SSNLF',
  'Texas Instruments': 'TXN', Dell: 'DELL', TSMC: 'TSM', AWS: 'AMZN', 'Microsoft Azure': 'MSFT', 'Google Cloud': 'GOOGL', Google: 'GOOGL', CoreWeave: 'CRWV', Oracle: 'ORCL', Meta: 'META', ASML: 'ASML', Microsoft: 'MSFT', Amazon: 'AMZN', Micron: 'MU',
  Photronics: 'PLAB', Toppan: 'TOPPAN', DNP: 'DNP', STMicroelectronics: 'STM', Microchip: 'MCHP', NXP: 'NXPI', MSI: 'MSI', Gigabyte: 'GIGA', HP: 'HPQ', Lenovo: 'LNVGY',
  Tesla: 'TSLA', Figure: 'FIGURE', Unitree: 'UNITREE', Agility: 'AGIL', IBM: 'IBM', 'Google Quantum AI': 'GOOGL', IonQ: 'IONQ', Quantinuum: 'QNTM', Rigetti: 'RGTI',
  XREAL: 'XREAL', Snap: 'SNAP', OpenAI: 'OPENAI', Anthropic: 'ANTH', DeepSeek: 'DSEEK',
};
/** Rough company value in USD around 2025 (market cap, or last private valuation; a division shows its parent). */
export const WORTH: Record<string, number> = {
  NVIDIA: 4.3e12, Apple: 3.8e12, Microsoft: 3.7e12, 'Microsoft Azure': 3.7e12, Google: 3e12, 'Google Cloud': 3e12, 'Google Quantum AI': 3e12, AWS: 2.4e12, Amazon: 2.4e12,
  Meta: 1.8e12, TSMC: 1.5e12, Tesla: 1.4e12, Oracle: 8e11, OpenAI: 5e11, Samsung: 3.5e11, 'Samsung Foundry': 3.5e11, AMD: 3.5e11, ASML: 3e11, IBM: 2.8e11,
  xAI: 2e11, Anthropic: 1.8e11, Intel: 1.7e11, 'Intel Foundry': 1.7e11, Qualcomm: 1.8e11, 'Texas Instruments': 1.6e11, Dell: 9e10, MediaTek: 7e10, CoreWeave: 6e10,
  NXP: 5.5e10, Figure: 3.9e10, Microchip: 3.5e10, HP: 2.7e10, STMicroelectronics: 2.5e10, IonQ: 2e10, Lenovo: 1.7e10, ASUS: 1.6e10, Snap: 1.3e10, Rigetti: 1e10,
  Quantinuum: 1e10, DNP: 1e10, Toppan: 9e9, Unitree: 7e9, Gigabyte: 6e9, MSI: 4e9, 'Boston Dynamics': 3e9, Agility: 2e9, Photronics: 1.5e9, ASRock: 1.4e9, XREAL: 1e9,
};
export const MKT_LEVELS = [
  { name: 'Off', pct: 0 }, { name: 'Online ads', pct: 0.03 }, { name: 'Campaigns', pct: 0.06 }, { name: 'Global launches', pct: 0.1 }, { name: 'Superstar keynotes', pct: 0.15 },
];

// ---------------------------------------------------------------- executives
export type Role = 'ceo' | 'cto' | 'cmo';
export const ROLES: Role[] = ['ceo', 'cto', 'cmo'];
export const ROLE_NAME: Record<Role, string> = { ceo: 'Chief Executive (CEO)', cto: 'Chief Technology Officer (CTO)', cmo: 'Chief Marketing Officer (CMO)' };
export const ROLE_EFFECT: Record<Role, string> = {
  ceo: 'Operations speed up every line (up to 20% faster); strategy makes the CTO and CMO stronger',
  cto: 'Research points up to 2× and research costs up to 25% lower; better AI models',
  cmo: 'Raises your brand and makes marketing work harder',
};
const KEY: Record<Role, keyof Skills> = { ceo: 'strat', cto: 'tech', cmo: 'mkt' };
export interface Skills { strat: number; tech: number; mkt: number; ops: number }
export interface Exec { name: string; role: Role; sk: Skills; real?: boolean; bio?: string; power?: 'advise' | 'act'; budget?: number; paid?: number }
// real executives: name, role, strategy, technology, marketing, operations, bio
const REAL: [string, Role, number, number, number, number, string][] = [
  ['Jensen Huang', 'ceo', 97, 90, 86, 82, 'Co-founded NVIDIA in 1993 and turned the GPU into the engine of AI.'],
  ['Lisa Su', 'ceo', 95, 92, 74, 90, 'Took AMD from near-bankruptcy in 2014 to Zen CPUs and Instinct AI GPUs.'],
  ['Morris Chang', 'ceo', 94, 86, 62, 92, 'Founded TSMC in 1987 and invented the pure-play foundry model.'],
  ['Jim Keller', 'cto', 72, 98, 40, 55, 'Chip architect behind DEC Alpha, AMD K8 and Zen, Apple A4/A5 and Tesla FSD.'],
  ['Bill Dally', 'cto', 70, 96, 45, 60, 'NVIDIA chief scientist; pioneer of stream processing and GPU interconnects.'],
  ['Mark Papermaster', 'cto', 74, 90, 48, 66, 'IBM Power, Apple iPhone hardware, then AMD CTO.'],
  ['Phil Schiller', 'cmo', 70, 55, 92, 62, 'Ran Apple worldwide marketing for decades from 1997.'],
  ['Jerry Sanders', 'cmo', 80, 50, 94, 70, 'Fairchild sales chief who founded AMD in 1969; a legendary salesman.'],
  ['Regis McKenna', 'cmo', 82, 45, 96, 60, 'Marketing pioneer behind the Intel microprocessor and Apple II launches.'],
];
const FIRST = ['Ava', 'Noah', 'Priya', 'Kenji', 'Sofia', 'Omar', 'Lena', 'Mateo', 'Amara', 'Wei', 'Elena', 'Kwame', 'Hana', 'Lucas', 'Zara', 'Ivan', 'Grace', 'Ravi'];
const LAST = ['Chen', 'Okafor', 'Patel', 'Novak', 'Silva', 'Kim', 'Haddad', 'Muller', 'Tanaka', 'Mensah', 'Rossi', 'Ali', 'Johansson', 'Nakamura', 'Ortiz', 'Ward', 'Wanjiru', 'Singh'];
const pick = <T,>(a: T[], rand: () => number) => a[Math.floor(rand() * a.length)];

// ---------------------------------------------------------------- AI models
export type ModelSize = 's' | 'm' | 'l' | 'x';
export const MODEL_SIZES: Record<ModelSize, { name: string; cost: number; time: number; gpus: number; q: number; api: number; suffix: string }> = {
  s: { name: 'Small model (8B parameters)', cost: 2e6, time: 60, gpus: 4, q: 62, api: 300, suffix: ' Mini' },
  m: { name: 'Mid model (70B)', cost: 2e7, time: 120, gpus: 32, q: 74, api: 2500, suffix: '' },
  l: { name: 'Large model (400B)', cost: 1.2e8, time: 200, gpus: 128, q: 84, api: 15000, suffix: ' Pro' },
  x: { name: 'Frontier reasoning model (2T mixture of experts)', cost: 6e8, time: 320, gpus: 512, q: 92, api: 80000, suffix: ' Ultra' },
};
const MODEL_NAMES = ['Nova', 'Atlas', 'Orion', 'Helix', 'Aurora', 'Zenith', 'Quasar', 'Titan', 'Lumen', 'Vega', 'Polaris', 'Cortex', 'Nimbus', 'Sable', 'Kestrel', 'Meridian'];
export interface Model { name: string; size: ModelSize; open: boolean; q: number }

// ---------------------------------------------------------------- sub-systems inside each section
export type SubKind = 'speed' | 'yield' | 'cost' | 'power' | 'cool' | 'net' | 'store' | 'elec' | 'cluster' | 'data' | 'serve' | 'team';
export interface Sub { id: string; name: string; kind: SubKind; real: string }
const S = (id: string, kind: SubKind, name: string, real: string): Sub => ({ id, kind, name, real });
export const SUBS: Record<Key, Sub[]> = {
  arch: [S('eda', 'speed', 'EDA compute farm', 'More Synopsys / Cadence licences and servers: simulations and timing runs finish sooner.'),
    S('emu', 'yield', 'Emulation & verification', 'Palladium / ZeBu emulators catch bugs before tape-out: fewer re-spins, more good mask sets.'),
    S('ip', 'cost', 'Reusable IP library', 'Re-use proven PCIe, HBM PHY and SerDes blocks instead of designing them again.')],
  wafers: [S('puller', 'speed', 'Crystal pullers', 'More Czochralski furnaces growing 300 mm ingots.'),
    S('epi', 'yield', 'Polishing & epitaxy', 'Flatter, cleaner wafers mean fewer defects later.'),
    S('contract', 'cost', 'Long-term silicon contract', 'Multi-year deals with SUMCO / Shin-Etsu fix a lower price.')],
  litho: [S('source', 'speed', 'EUV light source power', 'Raising tin-plasma power from 250 W towards 600 W exposes more wafers an hour.'),
    S('overlay', 'yield', 'Overlay & metrology (CD-SEM, OPC)', 'Measuring every layer keeps patterns aligned to ~1 nm: more working dies.'),
    S('chem', 'cost', 'Resist, gases & water recycling', 'Recycled ultrapure water and cheaper chemistry cut the cost per wafer.')],
  dicer: [S('laser', 'speed', 'Stealth laser dicing', 'Lasers cut inside the silicon: faster and no chipping.'),
    S('kgd', 'yield', 'Wafer probe: known-good die', 'Only tested dies go into expensive CoWoS packages.'),
    S('substrate', 'cost', 'Substrate & interposer supply', 'More suppliers for ABF substrates and interposers.')],
  assembly: [S('smt', 'speed', 'SMT pick-and-place', 'Faster placement heads populate boards quicker.'),
    S('aoi', 'yield', 'AOI & X-ray inspection', 'Cameras and X-ray find bad solder joints before boxing.'),
    S('bom', 'cost', 'Component sourcing (VRM, GDDR7)', 'Volume deals on memory, power stages and coolers.')],
  dc: [S('power', 'power', 'Power & substations', 'Transformers, switchgear and UPS: each level adds megawatts so GPUs never throttle.'),
    S('cool', 'cool', 'Cooling: air → liquid → immersion', 'Direct-to-chip liquid cooling lowers PUE from 1.6 towards 1.1: less power wasted.'),
    S('net', 'net', 'Networking: InfiniBand & NVLink', 'Faster links between GPUs: big training jobs run well, customers pay more.'),
    S('store', 'store', 'Storage & host CPUs', 'Fast NVMe storage and CPUs keep GPUs fed with data.'),
    S('ppa', 'elec', 'Power contract (solar, wind, nuclear)', 'Long-term power purchase agreements lower the price per kWh.')],
  cpufab: [S('bond', 'speed', 'Chiplet bonding', 'Faster die-to-substrate bonding for core and I/O chiplets.'),
    S('bin', 'yield', 'Binning (cores, clocks)', 'Dies with a weak core become 6-core parts instead of scrap.'),
    S('iod', 'cost', 'I/O die on an older node', 'The I/O die does not need the newest node: much cheaper.')],
  mcufab: [S('line200', 'speed', '200 mm mature-node line', 'High-volume older nodes (40-180 nm) run fast and cheap.'),
    S('flash', 'yield', 'Embedded flash test', 'Testing the on-chip flash catches weak bits.'),
    S('depr', 'cost', 'Fully paid-off tools', 'Depreciated machines make each chip cost cents.')],
  socfab: [S('info', 'speed', 'InFO fan-out packaging', 'Thin fan-out packages let phone chips stack memory on top.'),
    S('bin', 'yield', 'Power & thermal binning', 'Sort chips by how efficient they run at each clock.'),
    S('lic', 'cost', 'Modem & IP licences', 'Better licence deals for Arm cores and 5G modems.')],
  mobo: [S('reflow', 'speed', 'Reflow ovens', 'Longer, faster conveyor ovens solder more boards an hour.'),
    S('ict', 'yield', 'In-circuit test', 'Bed-of-nails testers catch shorts and missing parts.'),
    S('pcb', 'cost', 'PCB laminate contract', 'Volume deals on 8-12 layer boards.')],
  pcline: [S('cells', 'speed', 'Assembly cells', 'More benches with torque drivers and cable jigs.'),
    S('burn', 'yield', 'Burn-in & stress test', 'Hours of stress testing catch early failures before shipping.'),
    S('bulk', 'cost', 'Bulk component buying', 'Cheaper cases, PSUs, RAM and SSDs in volume.')],
  robots: [S('act', 'speed', 'Actuator line', 'Make motors and harmonic gearboxes in-house, faster.'),
    S('cal', 'yield', 'Calibration & testing', 'Every joint is calibrated; robots that fail walk tests are fixed, not scrapped.'),
    S('chain', 'cost', 'Battery & motor supply chain', 'Volume deals on cells, magnets and sensors.')],
  lab: [S('cluster', 'cluster', 'Cluster interconnect (NVLink, InfiniBand)', 'Thousands of GPUs train as one: models finish sooner.'),
    S('data', 'data', 'Data pipeline & curation', 'Cleaner, de-duplicated data and synthetic data make smarter models.'),
    S('serve', 'serve', 'Inference serving (vLLM, TensorRT)', 'Cheaper, faster answers: more API revenue per model.'),
    S('team', 'team', 'Research team', 'More researchers: more research points from every lab GPU.')],
  qfab: [S('cryo', 'speed', 'More dilution refrigerators', 'Extra cryostats cool chips in parallel: more systems an hour.'),
    S('qec', 'yield', 'Error correction', 'Better qubit coherence and surface-code decoding: more systems pass acceptance.'),
    S('he3', 'cost', 'Helium-3 supply contract', 'Long-term deals on scarce helium-3 and coax cabling.')],
  xr: [S('wg', 'speed', 'Waveguide nanoimprint', 'Imprint gratings in one stamp instead of e-beam writing each lens.'),
    S('led', 'yield', 'MicroLED mass transfer', 'Move millions of tiny LEDs at once with fewer dead pixels.'),
    S('frame', 'cost', 'Frame supply chain', 'Volume deals on frames, batteries and hinges.')],
  net: [S('serdes', 'speed', '224G SerDes lanes', 'Faster lanes per port: more switch bandwidth built per hour.'),
    S('cpo', 'yield', 'Co-packaged optics', 'Lasers inside the package: fewer failed optical links.'),
    S('nos', 'cost', 'Network OS', 'One open network OS for every switch: cheaper to build and support.')],
  auto: [S('safety', 'yield', 'ISO 26262 safety', 'Lock-step safety cores and redundancy pass car makers\' audits first time.'),
    S('sim', 'speed', 'Driving simulation', 'Billions of simulated miles validate each computer faster.'),
    S('tier1', 'cost', 'Tier-1 supplier deals', 'Volume enclosure, connector and board deals with car suppliers.')],
  soft: [S('devs', 'speed', 'Engineering teams', 'More developers ship features faster.'),
    S('qa', 'yield', 'Automated testing', 'CI pipelines and AI code review catch bugs before release.'),
    S('cloud', 'cost', 'Cloud hosting deal', 'Run the software on your own data centre: cheaper hosting.')],
  memfab: [S('tsv', 'speed', 'TSV stacking line', 'Drill and bond more HBM stacks an hour.'),
    S('euvm', 'yield', 'EUV for DRAM', 'Finer DRAM cells print with fewer defects.'),
    S('bulk', 'cost', 'Wafer supply deal', 'Long-term deals on DRAM wafers.')],
  equip: [S('opt', 'speed', 'Optics shop', 'Grind and coat mirrors and lenses in-house, faster.'),
    S('accept', 'yield', 'Factory acceptance', 'Every tool is tested on real wafers before it ships.'),
    S('svc', 'cost', 'Service network', 'Field engineers near every fab cut warranty costs.')],
  eda: [S('ai', 'speed', 'AI-driven design', 'Reinforcement learning places and routes chips faster.'),
    S('sign', 'yield', 'Sign-off accuracy', 'Timing and power sign-off that foundries trust first time.'),
    S('cloud', 'cost', 'Cloud licences', 'Run the tools on your own data centre.')],
  enginefab: [S('print', 'speed', '3D-printed engine parts', 'Print injectors and turbopump parts in one piece: faster builds.'),
    S('test', 'yield', 'Engine test stand', 'Every engine is fired on a test stand before it flies.'),
    S('alloy', 'cost', 'Own superalloys', 'Make your own heat-resistant alloys instead of buying them.')],
  boosterfab: [S('weld', 'speed', 'Friction-stir welding', 'Robots weld the stainless tanks faster.'),
    S('land', 'yield', 'Landing software', 'Better guidance lands more boosters, so fewer are lost.'),
    S('reuse', 'cost', 'Rapid reuse', 'Refly boosters within days with little refurbishment.')],
  satfab: [S('line', 'speed', 'Satellite assembly line', 'Build satellites like cars, several a day.'),
    S('rad', 'yield', 'Radiation testing', 'Chips that survive space radiation: fewer dead satellites.'),
    S('laser', 'cost', 'Laser links', 'Satellites talk to each other by laser: fewer ground stations.')],
  launch: [S('pad', 'speed', 'Second launch pad', 'Launch more often from two pads.'),
    S('ground', 'yield', 'Ground stations', 'More gateways and better user dishes: happier customers.'),
    S('dish', 'cost', 'Cheaper user dishes', 'Mass-produce the dishes customers need at home.')],
  neuro: [S('robot', 'speed', 'Surgical robot', 'A robot inserts the electrode threads in minutes.'),
    S('trial', 'yield', 'Clinical trials', 'Careful trials prove the implant is safe and get approval.'),
    S('chip', 'cost', 'Own low-power chip', 'Your own chip in the implant: cheaper and cooler.')],
  bionics: [S('emg', 'speed', 'Muscle-signal decoding', 'AI reads muscle signals so each limb is fitted faster.'),
    S('fit', 'yield', 'Custom fitting', '3D scans make every socket fit first time.'),
    S('motor', 'cost', 'Motor supply chain', 'Share motors and batteries with your humanoid robots.')],
  secops: [S('soc', 'speed', 'AI security centre', 'AI agents triage alerts around the clock.'),
    S('intel', 'yield', 'Threat intelligence', 'Seeing attacks on millions of devices stops them everywhere.'),
    S('cloud', 'cost', 'Own cloud', 'Run the service on your own data centre.')],
  warehouse: [S('amr', 'speed', 'Shelf-moving robots', 'Robots carry whole shelves to the packers: orders ship faster.'),
    S('wms', 'yield', 'Warehouse management system', 'Software slots every box where it is picked fastest.'),
    S('pack', 'cost', 'Automated packing', 'Machines size and seal each box: cheaper to ship.')],
  biotech: [S('fold', 'speed', 'Protein models', 'AI predicts protein shapes and finds drug candidates fast.'),
    S('trials', 'yield', 'Smarter trials', 'AI picks the right patients: more drugs pass their trials.'),
    S('mfg', 'cost', 'Contract manufacturing', 'Cheaper production of each approved medicine.')],
  phonefab: [S('line', 'speed', 'Automated assembly', 'Robots fit screens and cameras: more phones an hour.'),
    S('qa', 'yield', 'Drop and water testing', 'Every phone is tested before it ships: fewer returns.'),
    S('oled', 'cost', 'Own OLED displays', 'Make your own screens instead of buying them.')],
  laptopline: [S('cnc', 'speed', 'CNC unibody cases', 'Machine each aluminium case from one block: faster builds.'),
    S('burn', 'yield', 'Battery and burn-in tests', 'Catch weak batteries and boards before customers do.'),
    S('odm', 'cost', 'Contract manufacturers', 'Partners in Taiwan and China build the volume models for less.')],
  dronefab: [S('arms', 'speed', 'Automated arm assembly', 'Robots fit motors and propellers.'),
    S('fly', 'yield', 'Flight testing', 'Every drone flies a test pattern before it ships.'),
    S('carbon', 'cost', 'Own carbon frames', 'Mould your own carbon-fibre frames.')],
  serverfab: [S('rackline', 'speed', 'Rack integration line', 'Build and cable whole racks on a moving line.'),
    S('liquid', 'yield', 'Liquid cooling tests', 'Every rack is pressure-tested and burned in at full power.'),
    S('shelf', 'cost', 'Own power shelves', 'Design your own power supplies and busbars.')],
  solarfab: [S('cells', 'speed', 'Faster cell lines', 'More cells a minute from each line.'),
    S('el', 'yield', 'EL inspection', 'Electroluminescence cameras spot cracked cells.'),
    S('poly', 'cost', 'Own polysilicon', 'Refine your own silicon instead of buying it.')],
  batteryfab: [S('dry', 'speed', 'Dry electrode coating', 'Coat electrodes without slow drying ovens.'),
    S('form', 'yield', 'Formation and ageing', 'Charge and age every cell to weed out bad ones.'),
    S('lfp', 'cost', 'LFP chemistry', 'Iron-phosphate cells need no costly nickel or cobalt.')],
  reactor: [S('module', 'speed', 'Factory-built modules', 'Build reactor modules on a line and ship them by truck.'),
    S('passive', 'yield', 'Passive safety tests', 'Prove the reactor cools itself with no power: faster approval.'),
    S('fuel', 'cost', 'Fuel supply deals', 'Long contracts for enriched uranium fuel.')],
  robotaxi: [S('depot', 'speed', 'Charging depots', 'Cars charge and get cleaned automatically between rides.'),
    S('remote', 'yield', 'Remote assistance', 'People help stuck cars from a control room: fewer cancelled rides.'),
    S('maint', 'cost', 'Fleet maintenance AI', 'Predict repairs before cars break down.')],
  games: [S('eng', 'speed', 'Game engine', 'Your own engine with path tracing ships games faster.'),
    S('qa', 'yield', 'Playtesting', 'Thousands of testers find bugs before launch.'),
    S('pub', 'cost', 'Publishing deals', 'Cheaper store fees and marketing for each game.')],
  stream: [S('enc', 'speed', 'Hardware video encoders', 'Each GPU streams more players at 4K.'),
    S('edge', 'yield', 'Edge data centres', 'Servers near players: low lag, fewer dropped sessions.'),
    S('lib', 'cost', 'Game library deals', 'Cheaper licences for the games in the catalogue.')],
};
export const SUB_MAX = 10;
/** Levels a system can reach: data centre power goes to 25 so millions of GPUs never throttle. */
export const subMax = (k: Key, id: string) => k === 'dc' && id === 'power' ? 25 : SUB_MAX;
export const subLvl = (g: Game, k: Key, kind: SubKind) => SUBS[k].filter(s => s.kind === kind).reduce((a, s) => a + (g.biz.sub[`${k}.${s.id}`] ?? 0), 0);
export const subCost = (g: Game, k: Key, id: string) => Math.round(UPGRADES[k].base * 2.4 * 1.85 ** (g.biz.sub[`${k}.${id}`] ?? 0)); // in step with upCost: 3x table price x 0.8
export const SUB_EFFECT: Record<SubKind, string> = {
  speed: '6% faster per level', yield: '+5% extra output per level', cost: '12% lower running cost per level', power: '+80% megawatts per level',
  cool: 'PUE −0.05 per level', net: '+6% rental price per level', store: '+3% rental price per level', elec: '−10% price per kWh per level',
  cluster: '12% faster training per level', data: '+0.6 model quality per level', serve: '+10% API revenue per level', team: '+10% lab research points per level',
};

// ---------------------------------------------------------------- state
export interface Biz {
  price: Partial<Record<Seg, number>>; brand: number; mkt: number;
  rivalP: Record<string, number>;
  execs: Partial<Record<Role, Exec>>; pool: Exec[]; poolT: number;
  models: Model[]; training: { size: ModelSize; open: boolean; left: number; total: number } | null;
  sub: Record<string, number>; frac: Partial<Record<Key, number>>;
  execMonth: number; execLog: string[]; proposals: Decision[];
  labShare?: number; // share of GPUs the CEO wants in the AI lab (the rest earn rent in the data centre)
  ctoUps?: { spent: number; n: number; secs: [string, [string, number][]][] }; // the CTO's latest month of section system upgrades, for HQ
  company: string; founder: string; // the player's company and their own name, shown in the market, HQ and leaderboards
  logo?: { icon: string; color: string }; // your logo: an emoji (or your initials) on a colour
  autoTrain?: boolean; // default on: the CTO trains and releases models
  actAll?: boolean; // older saves' executives were switched to act on their own once
  know?: Partial<Record<Seg, number>>; // product knowledge points per product (and cloud / AI API), 0 up to knowCap
  ev?: number; // this year's world event (index into EVENTS)
  rgen?: Partial<Record<Seg, number>>; ry?: number; // rival product generations per market, and the last year they launched
}
export const newBiz = (): Biz => ({ price: {}, brand: 50, mkt: 0, rivalP: {}, execs: {}, pool: [], poolT: 0, models: [], training: null, sub: {}, frac: {}, execMonth: 0, execLog: [], proposals: [], company: 'Silicon Empire', founder: 'Founder' });

// ---------------------------------------------------------------- executive effects
const ex = (g: Game, r: Role) => g.biz.execs[r];
const lead = (g: Game) => { const c = ex(g, 'ceo'); return c ? 1 + (c.sk.strat - 50) / 250 : 1; };
export const execSpeed = (g: Game) => { const c = ex(g, 'ceo'); return c ? 1 - c.sk.ops / 500 : 1; };
export const execRP = (g: Game) => { const c = ex(g, 'cto'); return c ? 1 + c.sk.tech / 100 * lead(g) : 1; };
export const execResCost = (g: Game) => { const c = ex(g, 'cto'); return c ? 1 - c.sk.tech / 400 : 1; };
const cmoPower = (g: Game) => { const c = ex(g, 'cmo'); return c ? c.sk.mkt / 100 * lead(g) : 0; };
export const execFee = (e: Exec) => Math.round(20000 * 2 ** ((e.sk[KEY[e.role]] - 50) / 8) * (e.real ? 1.5 : 1));
export const execSalary = (e: Exec) => execFee(e) / 2000; // $ a second
export const maxTraitsCost = (e: Exec) => execFee({ ...e, sk: { strat: 100, tech: 100, mkt: 100, ops: 100 } }) - execFee(e) / 2;

function genExec(role: Role, rand: () => number): Exec {
  const sk = { strat: 40 + Math.round(rand() * 40), tech: 40 + Math.round(rand() * 40), mkt: 40 + Math.round(rand() * 40), ops: 40 + Math.round(rand() * 40) };
  sk[KEY[role]] = Math.min(95, sk[KEY[role]] + 15);
  return { name: `${pick(FIRST, rand)} ${pick(LAST, rand)}`, role, sk };
}
/** Candidates for a seat: real executives first, then the current pool. */
export function candidates(g: Game, role: Role): Exec[] {
  const taken = Object.values(g.biz.execs).map(e => e?.name);
  const real = REAL.filter(r => r[1] === role).map(([name, , strat, tech, mkt, ops, bio]) => ({ name, role, real: true, bio, sk: { strat, tech, mkt, ops } }));
  return [...real, ...g.biz.pool.filter(e => e.role === role)].filter(e => !taken.includes(e.name));
}
export function refreshPool(g: Game, rand: () => number = Math.random) {
  g.biz.pool = ROLES.flatMap(r => [0, 1, 2].map(() => genExec(r, rand)));
  g.biz.poolT = 180;
}
export function hire(g: Game, e: Exec): string {
  if (g.biz.execs[e.role]) return 'That seat is taken: let the current one go first.';
  const fee = execFee(e);
  if (g.cash < fee) return `The signing fee is $${Math.round(fee).toLocaleString('en-US')}.`;
  g.cash -= fee; book(g, 'salaries', fee); g.biz.execs[e.role] = structuredClone(e);
  g.biz.pool = g.biz.pool.filter(x => x.name !== e.name);
  return '';
}
export const fire = (g: Game, r: Role) => { delete g.biz.execs[r]; };
export function maxTraits(g: Game, r: Role): string {
  const e = g.biz.execs[r]; if (!e) return 'Nobody in that seat.';
  const c = maxTraitsCost(e); if (g.cash < c) return `Executive coaching costs $${Math.round(c).toLocaleString('en-US')}.`;
  g.cash -= c; book(g, 'salaries', c); e.sk = { strat: 100, tech: 100, mkt: 100, ops: 100 };
  return '';
}

// ---------------------------------------------------------------- market maths
const openBoost = (g: Game) => Math.min(0.15, g.biz.models.filter(m => m.open).reduce((a, m) => a + m.q / 100 * 0.04, 0));
const bestClosed = (g: Game) => g.biz.models.filter(m => !m.open).reduce((a, m) => Math.max(a, m.q), 0);
/** Your product quality in a market (1 = market average): technology plus product knowledge (100 points = +0.7). */
export const quality = (g: Game, s: Seg) => techQuality(g, s) + knowOf(g, s) * KNOW_Q;
/** Quality from research, lithography and open models. */
function techQuality(g: Game, s: Seg): number {
  const L = lithoTier(g), r = g.res;
  switch (s) {
    case 'chip': case 'card': return 0.7 + 0.06 * (r.gpu + r.hbm) + 0.04 * L + 0.02 * r.sw + openBoost(g) + 0.1 * synergy(g, 'memfab'); // your own HBM
    case 'dram': return 0.75 + 0.07 * r.hbm + 0.03 * L;
    case 'tool': return 0.75 + 0.08 * r.fab + 0.03 * L;
    case 'edalic': return 0.75 + 0.05 * r.sw + 0.03 * r.gpu;
    case 'game': return 0.75 + 0.05 * (r.gpu + r.sw);
    case 'engine': case 'booster': return 0.7 + 0.06 * r.robot + 0.04 * r.future;
    case 'sat': case 'satnet': return 0.75 + 0.05 * (r.sw + r.future);
    case 'implant': return 0.7 + 0.06 * r.future + 0.04 * r.model;
    case 'bionic': return 0.7 + 0.08 * r.robot;
    case 'cyber': return 0.75 + 0.06 * r.sw + 0.04 * r.model;
    case 'drug': return 0.7 + 0.06 * r.model + 0.04 * r.quantum;
    case 'phone': return 0.7 + 0.06 * (r.mobile + r.phones) + 0.04 * r.os;
    case 'laptop': return 0.75 + 0.05 * (r.cpu + r.laptops) + 0.04 * r.systems;
    case 'drone': return 0.7 + 0.06 * (r.auto + r.drones) + 0.04 * r.mobile;
    case 'rack': return 0.7 + 0.05 * (r.gpu + r.systems + r.servers) + 0.03 * r.net;
    case 'solar': return 0.75 + 0.05 * r.energy + 0.03 * r.fab;
    case 'battery': return 0.7 + 0.04 * r.energy + 0.06 * r.batteries;
    case 'smr': return 0.7 + 0.03 * r.energy + 0.06 * r.nuclear + 0.02 * r.future;
    case 'ride': return 0.7 + 0.04 * (r.auto + r.robotaxi + r.model);
    case 'cpu': return 0.7 + 0.08 * r.cpu + 0.05 * L + 0.1 * synergy(g, 'equip'); // your own fab tools
    case 'mobo': case 'pc': return 0.75 + 0.05 * r.cpu + 0.03 * r.gpu;
    case 'soc': case 'pwafer': return 0.75 + 0.08 * L + 0.1 * synergy(g, 'equip');
    case 'mcu': return 0.9 + 0.02 * L;
    case 'humanoid': return 0.7 + 0.08 * r.robot + 0.02 * r.model;
    case 'switch': return 0.75 + 0.05 * (r.sw + r.future);
    case 'carai': return 0.7 + 0.06 * r.robot + 0.04 * r.gpu;
    case 'app': return 0.75 + 0.06 * r.sw + 0.04 * r.model;
    case 'gamepass': return 0.75 + 0.05 * (r.gpu + r.sw);
    case 'compute': return 0.7 + 0.05 * (r.gpu + r.hbm + r.sw) + 0.02 * subLvl(g, 'dc', 'net') + 0.1 * synergy(g, 'memfab');
    case 'ai': return bestClosed(g) / 90;
    default: return 0.8 + 0.02 * g.up.arch;
  }
}
export const brandTarget = (g: Game) => Math.min(100, 35 + g.biz.mkt * 10 * (1 + cmoPower(g) / 2) + cmoPower(g) * 15 + Math.min(10, g.biz.models.filter(m => m.open).length * 2));
// quality cubed: a clearly better product beats a much cheaper one (1.8 vs 0.95 quality outsells a 7× cheaper open model; cheapness helps at most 2×)
const appeal = (q: number, brand: number, mkt: number, p: number) => q ** 3 * (0.5 + brand / 100) * (1 + 0.2 * mkt) * Math.min(2, 1 / (p * p)) * (p > 4 ? Math.exp(-(p - 4)) : 1);
export const priceLevel = (g: Game, s: Seg) => g.biz.price[s] ?? 1;
export const rivalPrice = (g: Game, s: Seg, r: Rival) => r.price * (g.biz.rivalP[`${s}:${r.co}`] ?? 1);
export interface Share { co: string; product: string; me?: boolean; share: number; p: number; q: number; brand: number }
export function shares(g: Game, s: Seg): Share[] {
  const rv = RIVALS[s] ?? [], p = priceLevel(g, s);
  const out: (Share & { a: number })[] = [{ co: g.biz.company, product: '', me: true, p, q: quality(g, s), brand: g.biz.brand, share: 0, a: 0 }];
  out[0].a = appeal(out[0].q, g.biz.brand, g.biz.mkt * (1 + cmoPower(g)), p);
  for (const r of rv) { const rp = rivalPrice(g, s, r); const q = rivalQ(g, s, r); out.push({ co: r.co, product: r.product, p: rp, q, brand: r.brand, share: 0, a: appeal(q, r.brand, r.mkt * 4, rp) }); }
  const tot = out.reduce((a, x) => a + x.a, 0) || 1;
  for (const x of out) x.share = x.a / tot;
  return out;
}
/** What each sale earns vs the base price: your price level × how many buyers you win (more than a fair share pays off). */
export function saleMult(g: Game, s: Seg): number {
  const sh = shares(g, s), n = sh.length;
  const boost = fxMul(g, 'sales');
  if (n < 2) return priceLevel(g, s) * boost;
  const d = Math.min(2, Math.max(0.3, (sh[0].share * n) ** 0.4 * 1.3));
  return priceLevel(g, s) * d * boost;
}
export const mktPct = (g: Game) => MKT_LEVELS[g.biz.mkt].pct;

// ---------------------------------------------------------------- product knowledge and IP licences
export const KNOW_MAX = 100, KNOW_Q = 0.007; // quality per knowledge point
export const knowOf = (g: Game, s: Seg) => g.biz.know?.[s] ?? 0;
/** Markets with knowledge and licences: every product, plus cloud GPU rental and the AI model API. */
export const knowSegs = (): Seg[] => [...SELLABLE, 'compute', 'ai']; // a function: SELLABLE is not ready yet when this module loads
/** The section behind a market (the data centre for cloud, the AI lab for the API). */
export const segSection = (s: Seg): Key => s === 'compute' ? 'dc' : s === 'ai' ? 'lab' : maker(s);
/** Is that section producing right now (the data centre and lab work while they hold GPUs)? */
const working = (g: Game, s: Seg) => s === 'compute' ? g.dc > 0 : s === 'ai' ? g.lab > 0 : g.st[maker(s)]?.t > 0;
/** Research tracks behind each market: every tier researched there gives +10 knowledge and raises the knowledge cap by 10 (stronger IP). */
export const SEG_TRACKS: Partial<Record<Seg, Track[]>> = {
  chip: ['gpu', 'hbm', 'sw', 'pack'], card: ['gpu', 'hbm', 'future', 'pack'], cpu: ['cpu', 'pack'], mobo: ['cpu', 'mem', 'systems'], pc: ['cpu', 'gpu', 'os', 'systems'], soc: ['fab', 'cpu', 'mobile', 'asic'], pwafer: ['fab', 'equip'], mask: ['fab', 'eda'], mcu: ['fab', 'mobile'],
  humanoid: ['robot', 'model', 'systems'], qpu: ['quantum'], glasses: ['future', 'mobile', 'os'], compute: ['gpu', 'hbm', 'sw', 'quantum', 'cloud'], ai: ['model'],
  switch: ['sw', 'future', 'net', 'asic'], carai: ['robot', 'model', 'gpu', 'auto', 'asic'], app: ['sw', 'model', 'os', 'apps', 'data', 'devtools'], gamepass: ['gpu', 'sw', 'games', 'apps'],
  dram: ['hbm', 'mem'], tool: ['fab', 'equip'], edalic: ['sw', 'gpu', 'eda', 'devtools'], game: ['gpu', 'sw', 'games', 'devtools'],
  engine: ['robot', 'future', 'space'], booster: ['robot', 'future', 'space'], sat: ['sw', 'future', 'space'], satnet: ['sw', 'future', 'space'], implant: ['future', 'model', 'bio'], bionic: ['robot', 'bio'], cyber: ['sw', 'model', 'security'], drug: ['model', 'quantum', 'bio'],
  phone: ['mobile', 'os', 'fab', 'phones'], laptop: ['cpu', 'systems', 'os', 'laptops'], drone: ['auto', 'mobile', 'robot', 'drones'], rack: ['gpu', 'systems', 'net', 'hbm', 'servers'],
  solar: ['energy', 'fab'], battery: ['energy', 'batteries'], smr: ['energy', 'future', 'nuclear'], ride: ['auto', 'model', 'robot', 'robotaxi'],
};
export const knowCap = (g: Game, s: Seg) => KNOW_MAX + 10 * (SEG_TRACKS[s] ?? []).reduce((a, t) => a + g.res[t], 0);
export const addKnow = (g: Game, it: Seg, v: number) => { (g.biz.know ??= {})[it] = Math.min(knowCap(g, it), knowOf(g, it) + v); };
/** Rival quality today: each yearly product launch adds 4% (up to 10 launches); AI rivals top out just under a 99 leaderboard score. */
export const RGEN_MAX = 10;
export const rivalQ = (g: Game, s: Seg, r: Rival) => Math.min(s === 'ai' ? 98 / 90 : 9, r.q * (1 + 0.04 * (g.biz.rgen?.[s] ?? 0)));
/** The rival with the best product in a market. */
export const bestRival = (g: Game, s: Seg) => (RIVALS[s] ?? []).map(r => ({ ...r, q: rivalQ(g, s, r) })).reduce<Rival | null>((a, r) => !a || r.q > a.q ? r : a, null);
/** Knowledge points still needed for your quality to beat the best rival's by 0.05. */
export const knowGap = (g: Game, it: Seg) => { const r = bestRival(g, it); return r ? Math.max(0, Math.min(knowCap(g, it), Math.ceil((r.q + 0.05 - techQuality(g, it)) / KNOW_Q)) - knowOf(g, it)) : 0; };
/** An IP licence from the market leader: buy the knowledge to make the best product. Priced at 0.4% of the yearly world market per 100 points (cloud GPU rental ~$100B, AI APIs ~$30B a year). */
export const mktSize = (g: Game, it: Seg) => it === 'compute' ? 100e9 : it === 'ai' ? 30e9 : MARKET[it] ? MARKET[it]!.b * 1e9 * marketGrowth(g, it) : 0;
export const licenceCost = (g: Game, it: Seg) => mktSize(g, it) * 0.004 * knowGap(g, it) / 100;
/** Royalties a second while you make the best product: rivals license your IP, up to 2% of the yearly market at a 0.3 quality lead. */
export function royalty(g: Game, it: Seg): number {
  const r = bestRival(g, it), lead = r ? quality(g, it) - r.q : 0;
  return lead > 0 && working(g, it) ? mktSize(g, it) / 365 * 0.02 * Math.min(1, lead / 0.3) : 0;
}
export function buyLicence(g: Game, it: Seg): string {
  const gap = knowGap(g, it), c = licenceCost(g, it);
  if (!gap) return 'You already make the best product here.';
  if (g.cash < c) return `The licence costs $${Math.round(c).toLocaleString('en-US')}.`;
  g.cash -= c; book(g, 'rnd', c); addKnow(g, it, gap);
  return '';
}
/** Research points for 5 more knowledge points (dearer as you know more). */
export const studyCost = (g: Game, it: Seg) => Math.round(200 * (1 + knowOf(g, it) / 10));
export function study(g: Game, it: Seg): string {
  const c = studyCost(g, it);
  if (knowOf(g, it) >= knowCap(g, it)) return 'Knowledge is maxed: research this market\'s tech to raise the cap.';
  if (g.rp < c) return `Needs ${c} research points.`;
  g.rp -= c; addKnow(g, it, 5);
  return '';
}

// ---------------------------------------------------------------- world markets (real, about 2025)
/** Yearly world sales in 2025: b = $ billions, u = units, gr = yearly growth up to 2025. */
export const MARKET: Partial<Record<Item, { b: number; u: number; gr: number; who: string }>> = {
  mask: { b: 6, u: 6e5, gr: 0.05, who: 'chip makers' }, pwafer: { b: 140, u: 1.5e7, gr: 0.1, who: 'chip designers' },
  chip: { b: 200, u: 7e6, gr: 0.5, who: 'cloud and AI companies' }, card: { b: 50, u: 4.5e7, gr: 0.05, who: 'gamers and creators' },
  cpu: { b: 90, u: 3.5e8, gr: 0.03, who: 'PC and server makers' }, soc: { b: 45, u: 1.2e9, gr: 0.05, who: 'phone owners' },
  mcu: { b: 28, u: 3e10, gr: 0.07, who: 'car, appliance and device makers' }, mobo: { b: 15, u: 5e7, gr: 0.02, who: 'PC builders' },
  pc: { b: 50, u: 2.5e7, gr: 0.05, who: 'gamers' }, humanoid: { b: 2, u: 1.5e4, gr: 0.6, who: 'factories and warehouses' },
  qpu: { b: 1.5, u: 60, gr: 0.3, who: 'labs, banks and governments' }, glasses: { b: 15, u: 1.2e7, gr: 0.3, who: 'consumers' },
  switch: { b: 45, u: 2.5e6, gr: 0.25, who: 'cloud and AI data centres' }, carai: { b: 12, u: 1.5e7, gr: 0.25, who: 'car makers' },
  app: { b: 80, u: 2e8, gr: 0.35, who: 'businesses' }, gamepass: { b: 8, u: 5e7, gr: 0.3, who: 'gamers' },
  dram: { b: 170, u: 4e9, gr: 0.2, who: 'PC, phone and AI server makers' }, tool: { b: 115, u: 4e4, gr: 0.1, who: 'chip fabs' },
  edalic: { b: 18, u: 1.2e6, gr: 0.1, who: 'chip designers' }, game: { b: 190, u: 3e9, gr: 0.05, who: 'players' },
  engine: { b: 8, u: 2000, gr: 0.15, who: 'rocket builders' }, booster: { b: 15, u: 300, gr: 0.2, who: 'satellite operators and space agencies' },
  sat: { b: 20, u: 3000, gr: 0.15, who: 'telecom, Earth-imaging and defence' }, satnet: { b: 15, u: 6e6, gr: 0.6, who: 'homes, ships, planes and remote areas' },
  implant: { b: 2, u: 2e4, gr: 0.3, who: 'patients with paralysis' }, bionic: { b: 3, u: 5e5, gr: 0.12, who: 'amputees, hospitals and factories' },
  cyber: { b: 210, u: 3e8, gr: 0.12, who: 'every business' }, drug: { b: 300, u: 1e9, gr: 0.06, who: 'patients and hospitals' },
  phone: { b: 500, u: 1.2e9, gr: 0.03, who: 'nearly everyone' }, laptop: { b: 150, u: 1.8e8, gr: 0.03, who: 'students, workers and gamers' },
  drone: { b: 40, u: 1e7, gr: 0.15, who: 'farmers, filmmakers, delivery and defence' }, rack: { b: 250, u: 8e5, gr: 0.6, who: 'cloud and AI companies' },
  solar: { b: 120, u: 8e8, gr: 0.2, who: 'utilities, homes and data centres' }, battery: { b: 140, u: 2e7, gr: 0.25, who: 'car makers and power grids' },
  smr: { b: 5, u: 20, gr: 0.4, who: 'utilities and AI data centres' }, ride: { b: 3, u: 2e6, gr: 0.9, who: 'city riders' },
};
/** Size of a world market this year, as a multiple of its 2025 size: real growth to 2025, then 6% a year up to 2.5x (the world has only so many buyers). */
export const marketGrowth = (g: Game, it: Item) => { const m = MARKET[it]!, y = 2017 + g.fin.day / 365; return (1 + m.gr) ** (Math.min(y, 2025) - 2025) * Math.min(2.5, 1.06 ** Math.max(0, y - 2025)); };
/** How much of the demand you win you can actually supply: grows steeply with the section's upgrade level. */
export const reach = (g: Game, k: Key) => 2e-6 * (1 + g.up[k as keyof typeof g.up]) ** 3 * machines(g, k) * outMul(g, k);
/** World events (like Capitalism Lab's economy): one may happen each new year and changes demand in some markets for that year. */
export const EVENTS: { t: string; m: Partial<Record<Item | 'all', number>> }[] = [
  { t: '📉 Recession: buyers cut spending everywhere', m: { all: 0.8 } },
  { t: '🚀 AI boom: every company wants AI chips, servers and networks', m: { chip: 1.4, switch: 1.3, dram: 1.3, app: 1.2 } },
  { t: '⛏️ Crypto mining boom: graphics cards sell out', m: { card: 1.6, pc: 1.2 } },
  { t: '🚫 Export controls: AI chips can no longer go to some countries', m: { chip: 0.8, tool: 0.75 } },
  { t: '🌊 Chip shortage: buyers pay more for any chip they can get', m: { cpu: 1.25, mcu: 1.4, soc: 1.2, carai: 1.3 } },
  { t: '📱 Phone upgrade cycle: everyone buys a new phone', m: { soc: 1.35, glasses: 1.2 } },
  { t: '🎮 Blockbuster game launch: gamers upgrade', m: { game: 1.4, card: 1.2, pc: 1.2, gamepass: 1.3 } },
  { t: '🏭 Fab building wave: governments pay for new fabs', m: { tool: 1.4, mask: 1.3, pwafer: 1.2 } },
  { t: '💥 Memory price crash: too many DRAM fabs', m: { dram: 0.6 } },
  { t: '🛰️ Space race: governments buy launches and satellites', m: { booster: 1.4, sat: 1.3, satnet: 1.2, engine: 1.3 } },
  { t: '🦠 Pandemic: medicine and remote work boom, factories slow', m: { drug: 1.5, cyber: 1.3, satnet: 1.2, pc: 1.2, carai: 0.8 } },
  { t: '🔓 Huge cyber attack: every company buys security', m: { cyber: 1.6 } },
  { t: '⚡ Power crunch: AI data centres buy every reactor, battery and solar panel', m: { smr: 1.6, battery: 1.3, solar: 1.3, rack: 0.9 } },
  { t: '📱 AI upgrade cycle: everyone buys a new phone and laptop', m: { phone: 1.3, laptop: 1.3, soc: 1.2 } },
  { t: '🤖 Robots in every warehouse: humanoid orders jump', m: { humanoid: 1.6, carai: 1.2 } },
];
export const evMul = (g: Game, it: Item) => { const e = EVENTS[g.biz.ev ?? -1]; return e ? (e.m[it] ?? 1) * (e.m.all ?? 1) : 1; };
/** The section that makes an item. */
export const maker = (it: Item) => (Object.keys(STATIONS) as Key[]).find(k => STATIONS[k].makes === it)!;
/** Sales a second to the world market: its size × your share × your price × your reach. Only while the section is working. */
export function worldSales(g: Game, it: Item): number {
  const m = MARKET[it], k = maker(it);
  if (!m || STATIONS[k].zone > g.zone || !(g.st[k].t > 0)) return 0;
  const games = it === 'card' || it === 'pc' || it === 'gamepass' ? 1 + 0.25 * synergy(g, 'games') : 1; // great games sell graphics cards and PCs
  return m.b * 1e9 * marketGrowth(g, it) / 365 * shares(g, it)[0].share * priceLevel(g, it) * reach(g, k) * games * evMul(g, it) * fxMul(g, 'sales');
}

// ---------------------------------------------------------------- data centre power
export const GPU_WATTS = [300, 400, 700, 700, 1000, 1400, 1800]; // V100, A100, H100, H200, B200, B300, Rubin (board power)
export function dcPower(g: Game) {
  const w = GPU_WATTS[Math.min(g.res.gpu, GPU_WATTS.length - 1)];
  const itMW = g.dc * w * 1.25 / 1e6;                     // + host CPUs, network and storage
  const pue = Math.max(1.08, 1.6 - 0.052 * subLvl(g, 'dc', 'cool'));
  const mw = itMW * pue, cap = 20 * 1.8 ** subLvl(g, 'dc', 'power');
  const kwh = 0.09 * 0.9 ** subLvl(g, 'dc', 'elec');
  // game time is compressed; power stays ~5-10% of rent, as in real GPU clouds
  return { w, itMW, pue, mw, cap, kwh, throttle: mw > cap ? cap / mw : 1, cost: mw * 3000 * kwh };
}

// ---------------------------------------------------------------- AI model training
export const trainTime = (g: Game, s: ModelSize) => MODEL_SIZES[s].time / (1 + g.lab / MODEL_SIZES[s].gpus / 2) / (1 + 0.12 * subLvl(g, 'lab', 'cluster'));
export function train(g: Game, s: ModelSize, open: boolean): string {
  const m = MODEL_SIZES[s];
  if (g.biz.training) return 'Already training a model.';
  if (g.lab < m.gpus) return `Needs ${m.gpus} GPUs in the lab (you have ${g.lab}).`;
  if (g.cash < m.cost) return `Training costs $${m.cost.toLocaleString('en-US')} (compute, data, researchers).`;
  g.cash -= m.cost; book(g, 'rnd', m.cost);
  const t = trainTime(g, s);
  g.biz.training = { size: s, open, left: t, total: t };
  return '';
}
export function apiIncome(g: Game) {
  const closed = g.biz.models.filter(m => !m.open).sort((a, b) => b.q - a.q);
  if (!closed.length) return 0;
  const sum = closed.reduce((a, m, i) => a + MODEL_SIZES[m.size].api * (m.q / 80) ** 3 * 0.6 ** i, 0);
  return sum * (1 + 0.1 * subLvl(g, 'lab', 'serve')) * saleMult(g, 'ai');
}
export const modelRP = (g: Game) => 1 + Math.min(0.3, g.biz.models.filter(m => m.open).length * 0.05);

// ---------------------------------------------------------------- per-second business tick
export function bizTick(g: Game, dt: number, rand: () => number, revenue: number) {
  const b = g.biz;
  g.cash -= revenue * mktPct(g); book(g, 'marketing', revenue * mktPct(g));
  for (const r of ROLES) { const e = b.execs[r]; if (e) { e.paid = (e.paid ?? 0) + execSalary(e) * dt; g.cash -= execSalary(e) * dt; book(g, 'salaries', execSalary(e) * dt); } }
  b.brand += (brandTarget(g) - b.brand) * Math.min(1, 0.01 * dt);
  if ((b.poolT -= dt) <= 0) refreshPool(g, rand);
  // rivals answer your market share with their prices
  for (const s of Object.keys(RIVALS) as Seg[]) {
    const rv = RIVALS[s]!, mine = shares(g, s)[0].share, fair = 1 / (rv.length + 1);
    for (const r of rv) {
      const k = `${s}:${r.co}`, cur = b.rivalP[k] ?? 1, target = Math.min(1.2, Math.max(0.7, 1 - 0.5 * (mine - fair)));
      b.rivalP[k] = Math.min(1.25, Math.max(0.65, cur + (target - cur) * 0.01 * dt + (rand() - 0.5) * 0.02 * Math.sqrt(dt)));
    }
  }
  // every new year rivals launch new products in about half the markets (+4% quality each)
  const y = Math.floor(year(g)); b.ry ??= y;
  if (y > b.ry) {
    b.ry = y; const who: string[] = [];
    for (const s of Object.keys(RIVALS) as Seg[]) if (rand() < 0.5 && (b.rgen?.[s] ?? 0) < RGEN_MAX) { (b.rgen ??= {})[s] = (b.rgen[s] ?? 0) + 1; who.push(bestRival(g, s)!.co); }
    b.ev = rand() < 0.6 ? Math.floor(rand() * EVENTS.length) : undefined; // most years bring news
    if (b.ev !== undefined) b.execLog = [`🌍 ${y}: ${EVENTS[b.ev].t}`, ...b.execLog].slice(0, 12);
    if (who.length) b.execLog = [`📰 ${y}: new launches from ${[...new Set(who)].slice(0, 5).join(', ')}: rivals' quality +4% in ${who.length} markets`, ...b.execLog].slice(0, 12);
  }
  const t = b.training;
  if (t && (t.left -= dt) <= 0) {
    const m = MODEL_SIZES[t.size], cto = b.execs.cto;
    const q = Math.min(99, m.q + g.res.model * 1.5 + (cto ? cto.sk.tech / 25 : 0) + subLvl(g, 'lab', 'data') * 0.6 + (rand() - 0.5) * 6);
    b.models.push({ name: `${pick(MODEL_NAMES, rand)}-${b.models.length + 1}${m.suffix}`, size: t.size, open: t.open, q: Math.round(q * 10) / 10 });
    b.training = null;
  }
  for (const s of knowSegs()) if (working(g, s)) addKnow(g, s, dt * 0.01); // learning by doing: every working section slowly gains knowledge
  const cto = b.execs.cto; // a CTO with power to act runs training; an advising one proposes it in HQ each month
  if (!b.training && b.autoTrain !== false && cto && cto.power !== 'advise') autoTrain(g);
}
/** Does your best model of this kind (closed API or open weights) beat every rival's model on the leaderboard? */
export const leads = (g: Game, open: boolean) => Math.max(0, ...g.biz.models.filter(m => m.open === open).map(m => m.q)) > Math.max(...(RIVALS.ai ?? []).map(r => rivalQ(g, 'ai', r) * 90));
/** The kind of model to train next: a closed API model first (it earns money), then whichever kind is not yet the best. */
export const nextOpen = (g: Game) => leads(g, false);
/** The lab's own plan: the biggest model its GPUs can train for at most a quarter of the cash and 15 minutes of revenue. Stops once both kinds lead. */
export function autoTrain(g: Game): string {
  const s = autoPlan(g);
  return s in MODEL_SIZES ? train(g, s as ModelSize, nextOpen(g)) : s;
}
/** The model size the lab would train now, or why it is waiting. */
export function autoPlan(g: Game): ModelSize | string {
  if (leads(g, false) && leads(g, true)) return 'Training paused: your closed and open models are already the best on the leaderboard.';
  const budget = Math.min(g.cash * 0.25, g.fin.revPS * 900); // never outspend what the company earns
  const s = (['x', 'l', 'm', 's'] as ModelSize[]).find(s => g.lab >= MODEL_SIZES[s].gpus && MODEL_SIZES[s].cost <= budget);
  if (s) return s;
  return g.lab < MODEL_SIZES.s.gpus ? `Waiting for ${MODEL_SIZES.s.gpus} GPUs in the lab (has ${g.lab}): carry graphics cards to the Frontier AI Lab.` : `Saving up: a small model costs ${MODEL_SIZES.s.cost.toLocaleString('en-US')} USD; the lab spends at most a quarter of your cash and 15 minutes of revenue.`;
}

/** Station sub-system purchase. */
export function buySub(g: Game, k: Key, id: string): boolean {
  const key = `${k}.${id}`, lvl = g.biz.sub[key] ?? 0, c = subCost(g, k, id);
  if (lvl >= subMax(k, id) || g.cash < c || !SUBS[k].some(s => s.id === id) || STATIONS[k].zone > g.zone) return false;
  g.cash -= c; g.biz.sub[key] = lvl + 1; book(g, 'capex', c);
  return true;
}
