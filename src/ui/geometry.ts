import type { Space } from '../game/board.ts';

type Color = 'lion' | 'slate' | 'plum' | 'sage' | 'amber' | 'gold';
type Panel = { points: string; at: [number, number]; color: Color; label: string };
const panel = (points: string, x: number, y: number, color: Color, label: string): Panel =>
  ({ points, at: [x, y], color, label });

export const PANELS: Record<Space, Panel> = {
  l0: panel('234,184 256,102 496,14 562,76 522,158 332,229', 399, 121, 'lion', 'Northwest Lion'),
  l1: panel('698,76 764,14 1004,102 1026,184 928,229 738,158', 861,121,'lion','Northeast Lion'),
  l2: panel('1088,253 1173,253 1252,500 1159,571 1058,438', 1144,407,'lion','Upper East Lion'),
  l3: panel('1159,655 1230,736 1130,954 1040,978 998,874 1078,708', 1112,807,'lion','Lower East Lion'),
  l4: panel('998,1024 985,1109 718,1214 662,1108 778,1022', 835,1102,'lion','Southeast Lion'),
  l5: panel('262,1024 482,1022 598,1108 542,1214 275,1109', 425,1102,'lion','Southwest Lion'),
  l6: panel('101,655 182,708 262,874 220,978 130,954 30,736', 148,807,'lion','Lower West Lion'),
  l7: panel('87,253 172,253 202,438 101,571 8,500', 116,407,'lion','Upper West Lion'),
  north: panel('562,76 698,76 738,158 728,271 532,271 522,158', 630,172,'slate','North Hall'),
  nwGate: panel('332,229 522,158 532,271 401,327', 453,245,'plum','Northwest Gate'),
  neGate: panel('738,158 928,229 859,327 728,271', 807,245,'plum','Northeast Gate'),
  nwCourt: panel('234,184 332,229 401,327 404,395 345,515 202,438 172,253', 280,344,'slate','Northwest Court'),
  neCourt: panel('1026,184 1088,253 1058,438 915,515 856,395 859,327 928,229',980,344,'slate','Northeast Court'),
  wCourt: panel('202,438 345,515 272,664 182,708 101,655 101,571', 204,574,'slate','West Court'),
  eCourt: panel('1058,438 1159,571 1159,655 1078,708 988,664 915,515', 1056,574,'slate','East Court'),
  wGate: panel('182,708 272,664 350,808 262,874', 264,766,'plum','West Gate'),
  eGate: panel('988,664 1078,708 998,874 910,808', 996,766,'plum','East Gate'),
  swCourt: panel('350,808 541,880 482,1022 262,1024 220,978 262,874', 380,930,'slate','Southwest Court'),
  seCourt: panel('910,808 998,874 1040,978 998,1024 778,1022 719,880', 880,930,'slate','Southeast Court'),
  south: panel('541,880 719,880 778,1022 662,1108 598,1108 482,1022', 630,988,'plum','South Hall'),
  northBridge: panel('401,327 532,271 728,271 859,327 856,395 729,395 531,395 404,395', 630,338,'sage','North Gallery'),
  westBridge: panel('345,515 396,607 505,795 541,880 350,808 272,664', 390,722,'sage','West Gallery'),
  eastBridge: panel('915,515 988,664 910,808 719,880 755,795 864,607', 870,722,'sage','East Gallery'),
  innerNW: panel('404,395 531,395 589,523 505,519 551,596 396,607 345,515', 449,489,'plum','Northwest Chamber'),
  innerN: panel('531,395 729,395 671,523 630,469 589,523', 630,427,'amber','North Antechamber'),
  innerNE: panel('729,395 856,395 915,515 864,607 709,596 755,519 671,523', 811,489,'plum','Northeast Chamber'),
  innerSW: panel('396,607 551,596 525,658 592,663 505,795', 495,663,'amber','Southwest Antechamber'),
  innerSE: panel('864,607 755,795 668,663 735,658 709,596', 765,663,'amber','Southeast Antechamber'),
  innerS: panel('505,795 592,663 630,730 668,663 755,795 719,880 541,880', 630,800,'plum','South Chamber'),
  regalia: panel('630,469 671,523 755,519 709,596 735,658 668,663 630,730 592,663 525,658 551,596 505,519 589,523', 630,589,'gold','Regalia'),
};

export const JUNCTIONS = [[345,515],[915,515],[541,880],[719,880]];
export const OUTLINE = '8,500 87,253 172,253 234,184 256,102 496,14 562,76 698,76 764,14 1004,102 1026,184 1088,253 1173,253 1252,500 1159,571 1159,655 1230,736 1130,954 1040,978 998,1024 985,1109 718,1214 662,1108 598,1108 542,1214 275,1109 262,1024 220,978 130,954 30,736 101,655 101,571';


