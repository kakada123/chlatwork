import { PDF_TOOLS } from "~/data/pdf-tools";

export type ToolStatus = "stable" | "beta" | "alpha" | "soon";
export type ToolCategory = "Utilities" | "PDF Tools" | "Developer Tools";

export type ToolDef = {
  key: string;
  name: string;
  route: string;
  enabled: boolean;
  status: ToolStatus;
  category: ToolCategory;
  description: string;
  availabilityOptional?: boolean;
};

export const TOOLS: ToolDef[] = [
  {
    key: "khmer-calendar",
    // Public local data remains usable during API outages; explicit admin disables still apply.
    availabilityOptional: true,
    name: "Khmer Calendar",
    route: "/tools/khmer-calendar",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Explore Khmer lunar dates, Cambodian public holidays, Buddhist holy days and traditional Khmer year details.",
  },
  {
    key: "room-13",
    name: "Room 13",
    route: "/tools/room-13",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Explore a haunted rental room in this first-person Cambodian horror game.",
  },
  {
    key: "youtube-downloader",
    name: "YouTube Video Downloader",
    route: "/tools/youtube-downloader",
    enabled: true,
    status: "beta",
    category: "Utilities",
    description: "Download a public YouTube video you own or have permission to save as an MP4.",
  },
  {
    key: "chlatwork-link",
    name: "ChlatWork Link",
    route: "/link",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Create a beautiful profile page for all your links, with themes and a shareable QR code.",
  },
  {
    key: "payback-calculator",
    name: "PayBack Calculator",
    route: "/tools/payback-calculator",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Split group spending and calculate who pays who.",
  },
  {
    key: "image-compress",
    name: "Image Compressor",
    route: "/tools/image-compress",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Batch compress images instantly without uploading to a conversion server.",
  },
  {
    key: "image-to-pdf",
    name: "Image to PDF Converter",
    route: "/tools/image-to-pdf",
    enabled: true,
    status: "stable",
    category: "PDF Tools",
    description:
      "Convert JPG, PNG, and WebP images into one clean PDF file instantly.",
  },
  ...PDF_TOOLS,
  {
    key: "qr",
    name: "QR Code Generator",
    route: "/tools/qr",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Generate QR codes for links, menus, forms, Telegram links, and text.",
  },
  {
    key: "scan-qr",
    name: "QR Scanner",
    route: "/tools/scan-qr",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Scan QR codes from uploaded images, screenshots, or photos locally in your browser.",
  },
  {
    key: "wifi-qr",
    name: "Wi-Fi QR Generator",
    route: "/tools/wifi-qr",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Generate Wi-Fi QR to connect instantly by scanning.",
  },
  {
    key: "text-to-voice",
    name: "Text to Voice",
    route: "/tools/text-to-voice",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Read Khmer or English text aloud with automatic language detection.",
  },
  {
    key: "khmer-unicode-fixer",
    name: "Khmer Unicode Fixer",
    route: "/tools/khmer-unicode-fixer",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Clean and normalize copied Khmer Unicode text for documents, posts, and forms.",
  },
  {
    key: "calculator",
    name: "Date Calculator",
    route: "/tools/calculator",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Quick calculations with history.",
  },
  {
    key: "stopwatch",
    name: "Stopwatch",
    route: "/tools/stopwatch",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Measure elapsed time with pause, resume, and split and total lap times.",
  },
  {
    key: "barcode",
    name: "Barcode Generator",
    route: "/tools/barcode",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Generate CODE128, EAN13, UPC, and CODE39 barcodes as sharp SVG files.",
  },
  {
    key: "scan-barcode",
    name: "Barcode Scanner",
    route: "/tools/scan-barcode",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Scan barcodes from uploaded images, labels, screenshots, or camera photos locally.",
  },
  {
    key: "expense-tracker",
    name: "Expense Tracker",
    route: "/tools/expense-tracker",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description: "Track daily expenses with budget, breakdown, and insights.",
  },
  {
    key: "lucky-draw",
    name: "Random Winner Picker",
    route: "/tools/lucky-draw",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Add participants, spin a lucky draw wheel, and pick random winners.",
  },
  {
    key: "kla-klok",
    name: "Kla Klok",
    route: "/tools/kla-klok",
    enabled: true,
    status: "stable",
    category: "Utilities",
    description:
      "Play the Khmer three-dice game casually with virtual points only.",
  },
  {
    key: "json-formatter",
    name: "JSON Formatter / Validator",
    route: "/tools/json-formatter",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Pretty print, minify, and validate JSON.",
  },
  {
    key: "jwt-decoder",
    name: "JWT Decoder",
    route: "/tools/jwt-decoder",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Decode JWT header, payload, and token timing claims.",
  },
  {
    key: "base64",
    name: "Base64 Encoder / Decoder",
    route: "/tools/base64",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Encode, decode, and convert files to Base64 locally.",
  },
  {
    key: "url-encoder",
    name: "URL Encoder / Decoder",
    route: "/tools/url-encoder",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Encode and decode URL components and query strings.",
  },
  {
    key: "regex-tester",
    name: "Regex Tester",
    route: "/tools/regex-tester",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Test regex patterns, flags, matches, and groups.",
  },
  {
    key: "uuid-generator",
    name: "UUID Generator",
    route: "/tools/uuid-generator",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Generate v4 UUIDs one at a time or in bulk.",
  },
  {
    key: "unix-timestamp",
    name: "Unix Timestamp Converter",
    route: "/tools/unix-timestamp",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Convert timestamps to dates and dates back to timestamps.",
  },
  {
    key: "cron-explainer",
    name: "Cron Expression Explainer",
    route: "/tools/cron-explainer",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Explain cron expressions and preview upcoming run times.",
  },
  {
    key: "hash-generator",
    name: "Hash Generator",
    route: "/tools/hash-generator",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description: "Generate MD5, SHA-1, SHA-256, and SHA-512 hashes.",
  },
  {
    key: "password-generator",
    name: "Password Generator",
    route: "/tools/password-generator",
    enabled: true,
    status: "stable",
    category: "Developer Tools",
    description:
      "Generate strong passwords with length and character controls.",
  },
];

export const ENABLED_TOOLS = TOOLS.filter((tool) => tool.enabled);

export const ALL_TOOLS_ICON_PATHS = [
  "M4 5h7v7H4V5Z",
  "M13 5h7v7h-7V5Z",
  "M4 14h7v5H4v-5Z",
  "M13 14h7v5h-7v-5Z",
];

export const TOOL_ICON_PATHS: Record<string, string[]> = {
  "khmer-calendar": ["M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z", "M7 2v4", "M17 2v4", "M3 9h18", "M7 13h2", "M15 13h2", "M7 17h2", "M15 17h2"],
  stopwatch: ["M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "M12 10v4l2 2", "M9 2h6", "M12 2v4", "M19 5l2 2"],
  "youtube-downloader": ["M4 5h16v10H4V5Z", "M10 8l5 2-5 2V8Z", "M12 17v5", "M9 19l3 3 3-3"],
  "chlatwork-link": ["M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1", "M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"],
  calculator: [
    "M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z",
    "M8 7.5h8",
    "M8.5 11.5h2",
    "M13.5 11.5h2",
    "M8.5 15.5h2",
    "M13.5 15.5h2",
    "M8.5 18h7",
  ],
  qr: [
    "M4 4h6v6H4V4Z",
    "M14 4h6v6h-6V4Z",
    "M4 14h6v6H4v-6Z",
    "M7 7h.01",
    "M17 7h.01",
    "M7 17h.01",
    "M14 14h2v2",
    "M19 14h1",
    "M14 20h6",
    "M18 18h2",
  ],
  "scan-qr": [
    "M4 4h6v6H4V4Z",
    "M14 4h6v6h-6V4Z",
    "M4 14h6v6H4v-6Z",
    "M7 7h.01",
    "M17 7h.01",
    "M7 17h.01",
    "M14 14h2v2",
    "M19 14h1",
    "M14 20h6",
    "M18 18h2",
  ],
  "wifi-qr": [
    "M4 4h6v6H4V4Z",
    "M14 4h6v6h-6V4Z",
    "M4 14h6v6H4v-6Z",
    "M13.5 15.5a5.5 5.5 0 0 1 7 0",
    "M15.5 18a2.5 2.5 0 0 1 3 0",
    "M17 20h.01",
  ],
  "payback-calculator": [
    "M8 6.5h10",
    "M8 6.5l3-3",
    "M8 6.5l3 3",
    "M16 17.5H6",
    "M16 17.5l-3-3",
    "M16 17.5l-3 3",
    "M7 12h10",
    "M12 9.5V14.5",
  ],
  "expense-tracker": [
    "M6 3h12a2 2 0 0 1 2 2v16l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2Z",
    "M8 8h8",
    "M8 12h8",
    "M8 16h5",
    "M16 16h.01",
  ],
  barcode: [
    "M4 5v14",
    "M7 5v14",
    "M11 5v14",
    "M13 5v14",
    "M17 5v14",
    "M20 5v14",
  ],
  "scan-barcode": [
    "M4 5v14",
    "M7 5v14",
    "M11 5v14",
    "M13 5v14",
    "M17 5v14",
    "M20 5v14",
  ],
  "image-compress": [
    "M4 5h16v14H4V5Z",
    "M8 11l3 3 2-2 4 4",
    "M8 9h.01",
    "M9 20v-3",
    "M15 20v-3",
    "M10 3v2",
    "M14 3v2",
  ],
  "image-to-pdf": [
    "M6 3.5h9l3.5 3.5V20.5h-12.5V3.5Z",
    "M15 3.5v4h4",
    "M8 13.5h8",
    "M8 16.5h4",
    "M13 12l3 3-3 3",
  ],
  "pdf-to-jpg": [
    "M6 3.5h9l3.5 3.5V20.5H6V3.5Z",
    "M15 3.5v4h4",
    "M8 13h8",
    "M8 16h4",
    "M13 12l3 3-3 3",
  ],
  "merge-pdf": ["M8 4h9v13H8V4Z", "M5 7h9v13H5V7Z", "M11 11h6", "M14 8v6"],
  "split-pdf": ["M6 3.5h12v17H6V3.5Z", "M12 4v16", "M9 9h1", "M14 15h1"],
  "compress-pdf": [
    "M6 3.5h12v17H6V3.5Z",
    "M9 8h6",
    "M8 14h8",
    "M10 11l2 2 2-2",
  ],
  "remove-pdf-pages": [
    "M7 4h10v16H7V4Z",
    "M9 8h6",
    "M10 12l4 4",
    "M14 12l-4 4",
  ],
  "reorder-pdf-pages": [
    "M8 4h10v13H8V4Z",
    "M5 7h10v13H5V7Z",
    "M9 11h4",
    "M9 15h3",
  ],
  "html-to-pdf": [
    "M6 3.5h12v17H6V3.5Z",
    "M9 9l-2 3 2 3",
    "M15 9l2 3-2 3",
    "M11 16l2-8",
  ],
  "text-to-pdf": ["M6 3.5h12v17H6V3.5Z", "M8 8h8", "M8 12h8", "M8 16h5"],
  "invoice-to-pdf": [
    "M6 3h12v18l-3-1.5L12 21l-3-1.5L6 21V3Z",
    "M9 8h6",
    "M9 12h6",
    "M9 16h3",
  ],
  "lucky-draw": [
    "M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.3 7.2 18l.9-5.4-3.9-3.8 5.4-.8L12 3Z",
    "M19 21l-3-3",
    "M5 21l3-3",
    "M12 15.3V21",
  ],
  "room-13": ["M5 21V3h14v18M3 21h18M15 13h1"],
  "kla-klok": [
    "M5 5h6v6H5V5Z",
    "M13 13h6v6h-6v-6Z",
    "M16 5h3v3",
    "M5 16h3v3",
  ],
  "text-to-voice": [
    "M4 9v6h4l5 4V5L8 9H4Z",
    "M16 9.5a4 4 0 0 1 0 5",
    "M18.5 7a7.5 7.5 0 0 1 0 10",
  ],
  "khmer-unicode-fixer": [
    "M6 3.5h12v17H6V3.5Z",
    "M8.5 8h7",
    "M8.5 12h7",
    "M8.5 16h4",
    "M15 15l1.5 1.5L20 13",
  ],
  base64: [
    "M7 7h4a3 3 0 0 1 0 6H7V7Z",
    "M7 13h5a3 3 0 0 1 0 6H7v-6Z",
    "M17 7v12",
  ],
  "json-formatter": [
    "M8 6H6a2 2 0 0 0-2 2v2a2 2 0 0 1-2 2 2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h2",
    "M16 6h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2 2 2 0 0 0-2 2v2a2 2 0 0 1-2 2h-2",
    "M10 12h4",
  ],
  "jwt-decoder": [
    "M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z",
    "M9 12h6",
    "M10 15h4",
    "M10 9h4",
  ],
  "url-encoder": [
    "M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1",
    "M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1",
  ],
  "uuid-generator": [
    "M5 5h6v6H5V5Z",
    "M13 5h6v6h-6V5Z",
    "M5 13h6v6H5v-6Z",
    "M14 14h1",
    "M18 14h1",
    "M14 18h5",
  ],
  "password-generator": [
    "M7 11V8a5 5 0 0 1 10 0v3",
    "M6 11h12v9H6v-9Z",
    "M12 15v2",
  ],
  "unix-timestamp": [
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
    "M12 7v5l3 2",
    "M4 22h16",
  ],
  "cron-explainer": [
    "M5 4h14v16H5V4Z",
    "M8 2v4",
    "M16 2v4",
    "M5 9h14",
    "M12 13v3l2 1",
  ],
  "regex-tester": [
    "M4 7h16",
    "M4 17h16",
    "M8 12h.01",
    "M12 12h.01",
    "M16 12h.01",
  ],
  "hash-generator": ["M10 3 8 21", "M16 3l-2 18", "M4 9h16", "M3 15h16"],
};

export const TOOL_ICON_CLASSES: Record<string, string> = {
  "room-13": "bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white",
  "khmer-calendar": "bg-rose-50 text-rose-700 group-hover:bg-rose-700 group-hover:text-white",
  stopwatch: "bg-cyan-50 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white",
  "youtube-downloader": "bg-red-50 text-red-700 group-hover:bg-red-600 group-hover:text-white",
  "chlatwork-link": "bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white",
  calculator:
    "bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white",
  qr: "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white",
  "scan-qr":
    "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white",
  "wifi-qr":
    "bg-cyan-50 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white",
  "payback-calculator":
    "bg-amber-50 text-amber-700 group-hover:bg-amber-500 group-hover:text-white",
  "expense-tracker":
    "bg-rose-50 text-rose-700 group-hover:bg-rose-600 group-hover:text-white",
  barcode:
    "bg-slate-100 text-slate-700 group-hover:bg-slate-800 group-hover:text-white",
  "scan-barcode":
    "bg-slate-100 text-slate-700 group-hover:bg-slate-800 group-hover:text-white",
  "image-compress":
    "bg-violet-50 text-violet-700 group-hover:bg-violet-600 group-hover:text-white",
  "image-to-pdf":
    "bg-amber-50 text-amber-700 group-hover:bg-amber-500 group-hover:text-white",
  "pdf-to-jpg":
    "bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white",
  "merge-pdf":
    "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white",
  "split-pdf":
    "bg-cyan-50 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white",
  "compress-pdf":
    "bg-violet-50 text-violet-700 group-hover:bg-violet-600 group-hover:text-white",
  "remove-pdf-pages":
    "bg-red-50 text-red-700 group-hover:bg-red-600 group-hover:text-white",
  "reorder-pdf-pages":
    "bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white",
  "html-to-pdf":
    "bg-zinc-100 text-zinc-700 group-hover:bg-zinc-800 group-hover:text-white",
  "text-to-pdf":
    "bg-lime-50 text-lime-700 group-hover:bg-lime-600 group-hover:text-white",
  "invoice-to-pdf":
    "bg-rose-50 text-rose-700 group-hover:bg-rose-600 group-hover:text-white",
  "lucky-draw":
    "bg-fuchsia-50 text-fuchsia-700 group-hover:bg-fuchsia-600 group-hover:text-white",
  "kla-klok":
    "bg-amber-50 text-amber-700 group-hover:bg-amber-500 group-hover:text-white",
  "text-to-voice":
    "bg-teal-50 text-teal-700 group-hover:bg-teal-600 group-hover:text-white",
  "khmer-unicode-fixer":
    "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white",
  base64:
    "bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white",
  "json-formatter":
    "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white",
  "jwt-decoder":
    "bg-amber-50 text-amber-700 group-hover:bg-amber-500 group-hover:text-white",
  "url-encoder":
    "bg-cyan-50 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white",
  "uuid-generator":
    "bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white",
  "password-generator":
    "bg-red-50 text-red-700 group-hover:bg-red-600 group-hover:text-white",
  "unix-timestamp":
    "bg-lime-50 text-lime-700 group-hover:bg-lime-600 group-hover:text-white",
  "cron-explainer":
    "bg-orange-50 text-orange-700 group-hover:bg-orange-500 group-hover:text-white",
  "regex-tester":
    "bg-purple-50 text-purple-700 group-hover:bg-purple-600 group-hover:text-white",
  "hash-generator":
    "bg-zinc-100 text-zinc-700 group-hover:bg-zinc-800 group-hover:text-white",
};
