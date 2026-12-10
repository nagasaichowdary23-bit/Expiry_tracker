import { jsPDF } from 'jspdf';

export interface PdfInventoryItem {
  name: string;
  brand?: string;
  category: string;
  storageLocation: string;
  quantity: number;
  unit: string;
  expiryStatus: string;
}

export interface PdfShoppingItem {
  name: string;
  done: boolean;
}

const DEFAULT_SAMPLE_ITEMS: PdfInventoryItem[] = [
  {
    name: 'Fresh Baby Spinach',
    brand: 'GreenLeaf Farms',
    category: 'Vegetables',
    storageLocation: 'Refrigerator',
    quantity: 250,
    unit: 'g',
    expiryStatus: 'Expires today',
  },
  {
    name: 'Organic Whole Milk',
    brand: 'MeadowPure',
    category: 'Dairy',
    storageLocation: 'Refrigerator',
    quantity: 1,
    unit: 'L',
    expiryStatus: 'In 2 day(s)',
  },
  {
    name: 'Greek Plain Yogurt',
    brand: 'Aegean Dairy',
    category: 'Dairy',
    storageLocation: 'Refrigerator',
    quantity: 500,
    unit: 'g',
    expiryStatus: 'In 5 days',
  },
  {
    name: 'Vitamin D3 2000 IU',
    brand: 'NutriCare',
    category: 'Medicines',
    storageLocation: 'Medicine cabinet',
    quantity: 1,
    unit: 'bottle',
    expiryStatus: 'Safe (45d left)',
  },
  {
    name: 'Sourdough Loaf',
    brand: 'Artisan Hearth',
    category: 'Packaged food',
    storageLocation: 'Pantry',
    quantity: 1,
    unit: 'loaf',
    expiryStatus: 'Expired (1d ago)',
  },
  {
    name: 'Almond Butter',
    brand: 'RoastCraft',
    category: 'Packaged food',
    storageLocation: 'Pantry',
    quantity: 1,
    unit: 'jar',
    expiryStatus: 'Safe (62d left)',
  },
];

const DEFAULT_SHOPPING_ITEMS: PdfShoppingItem[] = [
  { name: 'Organic Whole Milk (1 L)', done: false },
  { name: 'Fresh Baby Spinach (1 pack)', done: false },
  { name: 'Honeycrisp Apples (6 pcs)', done: true },
];

export function buildFreshnessPdfBuffer(options?: {
  items?: PdfInventoryItem[];
  shopping?: PdfShoppingItem[];
}): Buffer {
  const items = options?.items && options.items.length > 0 ? options.items : DEFAULT_SAMPLE_ITEMS;
  const shopping = options?.shopping && options.shopping.length > 0 ? options.shopping : DEFAULT_SHOPPING_ITEMS;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Emerald Header Banner
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Freshness Pocket Keeper', margin, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Stay Fresh. Save More. Waste Less. — Smart Household Inventory & Family Care', margin, 24);
  doc.setFontSize(8.5);
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, pageWidth - margin, 24, { align: 'right' });

  let y = 44;

  // Overview Section
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Platform Overview & Core Capabilities', margin, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const intro = doc.splitTextToSize(
    'Freshness Pocket Keeper helps individuals and families track product expiry dates across timezones, reduce household food and medicine waste, collaborate remotely through Family Connect, and check safe kitchen options with Freshness AI.',
    contentWidth
  );
  doc.text(intro, margin, y);
  y += intro.length * 4.6 + 4;

  // Feature Highlights Grid (2 columns)
  const features = [
    ['Expiry & Timezone Engine', 'Tracks Today, Within 3 Days, Within 7 Days, and Expired alerts in your local timezone.'],
    ['Barcode Scan & Verification', 'Looks up product name and brand via barcode while letting you confirm printed expiry dates.'],
    ['Family Connect & Parent Care', 'Invite family members with Viewer or Manager access without ever sharing account passwords.'],
    ['Freshness AI Assistant', 'Reads real inventory records to prioritize urgent safe items and remind you to discard expired goods.'],
    ['Simple Private Access', 'Sign in with your generated Account ID + 6-character password or Google Sign-In, with Recovery Code support.'],
    ['Interactive Demo & Offline HTML', 'Explore sample household data safely in Demo Mode or export portable CSV, HTML, and PDF summaries.'],
  ];

  const colGap = 6;
  const boxW = (contentWidth - colGap) / 2;
  const boxH = 21;

  for (let i = 0; i < features.length; i += 2) {
    for (let col = 0; col < 2; col++) {
      const feat = features[i + col];
      if (!feat) continue;
      const bx = margin + col * (boxW + colGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(bx, y, boxW, boxH, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(5, 150, 105);
      doc.text(feat[0], bx + 3.5, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(71, 85, 105);
      const wrapped = doc.splitTextToSize(feat[1], boxW - 7);
      doc.text(wrapped, bx + 3.5, y + 11.5);
    }
    y += boxH + 4;
  }

  y += 4;

  // Sample Inventory Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Household Inventory & Expiry Schedule', margin, y);
  y += 6;

  // Table header
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.rect(margin, y, contentWidth, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Product', margin + 3, y + 5.5);
  doc.text('Category', margin + 62, y + 5.5);
  doc.text('Storage', margin + 96, y + 5.5);
  doc.text('Qty', margin + 132, y + 5.5);
  doc.text('Expiry Status', margin + 150, y + 5.5);
  y += 8;

  items.forEach((item, idx) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 8.5, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 8.5, margin + contentWidth, y + 8.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    const label = item.brand ? `${item.name} (${item.brand})` : item.name;
    doc.text(label.slice(0, 32), margin + 3, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(item.category.slice(0, 18), margin + 62, y + 5.6);
    doc.text(item.storageLocation.slice(0, 18), margin + 96, y + 5.6);
    doc.text(`${item.quantity} ${item.unit}`.slice(0, 10), margin + 132, y + 5.6);

    if (item.expiryStatus.toLowerCase().includes('expired')) {
      doc.setTextColor(190, 18, 60);
    } else if (item.expiryStatus.toLowerCase().includes('today') || item.expiryStatus.includes('2 day')) {
      doc.setTextColor(180, 83, 9);
    } else {
      doc.setTextColor(5, 150, 105);
    }
    doc.setFont('helvetica', 'bold');
    doc.text(item.expiryStatus.slice(0, 18), margin + 150, y + 5.6);
    y += 8.5;
  });

  y += 8;
  if (y > 250) {
    doc.addPage();
    y = 20;
  }

  // Shopping Checklist
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Household Shopping Checklist', margin, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  shopping.forEach((s) => {
    doc.setTextColor(s.done ? 148 : 51, s.done ? 163 : 65, s.done ? 184 : 85);
    doc.text(`${s.done ? '[x]' : '[ ]'}  ${s.name}`, margin + 2, y);
    y += 5.5;
  });

  // Safety note footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Safety Reminder: Always verify printed expiry dates on product packaging and never consume expired food or expired medicines.',
    margin,
    pageHeight - 10
  );

  return Buffer.from(doc.output('arraybuffer'));
}
