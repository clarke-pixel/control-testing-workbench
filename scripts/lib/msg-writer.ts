// Minimal Outlook .msg writer, used only to build synthetic test fixtures.
// Produces a Compound File Binary (CFB) container following [MS-OXMSG]:
// variable-length properties in __substg1.0_* streams, fixed-length ones in the
// __properties_version1.0 stream, one recipient storage and one storage per attachment.
import CFB from "cfb";

const PT_LONG = 0x0003;
const PT_SYSTIME = 0x0040;
const PT_UNICODE = 0x001f;
const PT_BINARY = 0x0102;

function hex(n: number, width: number) {
  return n.toString(16).toUpperCase().padStart(width, "0");
}

function utf16(s: string) {
  return Buffer.from(s + "\0", "utf16le");
}

type Prop =
  | { id: number; type: typeof PT_UNICODE; value: string }
  | { id: number; type: typeof PT_BINARY; value: Buffer }
  | { id: number; type: typeof PT_LONG; value: number }
  | { id: number; type: typeof PT_SYSTIME; value: Date };

function toFiletime(d: Date): Buffer {
  const ft = (BigInt(d.getTime()) + 11644473600000n) * 10000n;
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(ft);
  return b;
}

/** Write a property storage (streams + properties stream) under `base`. */
function writeProps(cfb: CFB.CFB$Container, base: string, props: Prop[], header: Buffer) {
  const entries: Buffer[] = [header];
  for (const p of props) {
    const tag = ((p.id << 16) | p.type) >>> 0;
    const entry = Buffer.alloc(16);
    entry.writeUInt32LE(tag, 0);
    entry.writeUInt32LE(0x00000006, 4); // PROPATTR_READABLE | PROPATTR_WRITABLE
    if (p.type === PT_UNICODE || p.type === PT_BINARY) {
      const data = p.type === PT_UNICODE ? utf16(p.value) : p.value;
      entry.writeUInt32LE(data.length, 8);
      CFB.utils.cfb_add(cfb, `${base}__substg1.0_${hex(p.id, 4)}${hex(p.type, 4)}`, data);
    } else if (p.type === PT_LONG) {
      entry.writeInt32LE(p.value, 8);
    } else {
      toFiletime(p.value).copy(entry, 8);
    }
    entries.push(entry);
  }
  CFB.utils.cfb_add(cfb, `${base}__properties_version1.0`, Buffer.concat(entries));
}

export interface MsgInput {
  subject: string;
  body: string;
  fromName: string;
  fromEmail: string;
  to: { name: string; email: string }[];
  sentAt: Date;
  attachments: { fileName: string; mimeType: string; data: Buffer }[];
}

export function buildMsg(m: MsgInput): Buffer {
  const cfb = CFB.utils.cfb_new();
  // Empty named-property mapping storage, required by readers.
  CFB.utils.cfb_add(cfb, "/__nameid_version1.0/__substg1.0_00020102", Buffer.alloc(0));
  CFB.utils.cfb_add(cfb, "/__nameid_version1.0/__substg1.0_00030102", Buffer.alloc(0));
  CFB.utils.cfb_add(cfb, "/__nameid_version1.0/__substg1.0_00040102", Buffer.alloc(0));

  const topHeader = Buffer.alloc(32);
  topHeader.writeUInt32LE(m.to.length, 8); // next recipient id
  topHeader.writeUInt32LE(m.attachments.length, 12); // next attachment id
  topHeader.writeUInt32LE(m.to.length, 16); // recipient count
  topHeader.writeUInt32LE(m.attachments.length, 20); // attachment count

  writeProps(
    cfb,
    "/",
    [
      { id: 0x001a, type: PT_UNICODE, value: "IPM.Note" },
      { id: 0x0037, type: PT_UNICODE, value: m.subject },
      { id: 0x1000, type: PT_UNICODE, value: m.body },
      { id: 0x0c1a, type: PT_UNICODE, value: m.fromName },
      { id: 0x0c1f, type: PT_UNICODE, value: m.fromEmail },
      { id: 0x5d01, type: PT_UNICODE, value: m.fromEmail }, // sender SMTP address
      { id: 0x0e04, type: PT_UNICODE, value: m.to.map((t) => t.name).join("; ") },
      { id: 0x0039, type: PT_SYSTIME, value: m.sentAt }, // client submit time
      { id: 0x0e06, type: PT_SYSTIME, value: m.sentAt }, // delivery time
    ],
    topHeader,
  );

  m.to.forEach((r, i) => {
    writeProps(
      cfb,
      `/__recip_version1.0_#${hex(i, 8)}/`,
      [
        { id: 0x3001, type: PT_UNICODE, value: r.name },
        { id: 0x3003, type: PT_UNICODE, value: r.email },
        { id: 0x39fe, type: PT_UNICODE, value: r.email },
        { id: 0x0c15, type: PT_LONG, value: 1 }, // MAPI_TO
      ],
      Buffer.alloc(8),
    );
  });

  m.attachments.forEach((a, i) => {
    writeProps(
      cfb,
      `/__attach_version1.0_#${hex(i, 8)}/`,
      [
        { id: 0x3704, type: PT_UNICODE, value: a.fileName },
        { id: 0x3707, type: PT_UNICODE, value: a.fileName },
        { id: 0x3001, type: PT_UNICODE, value: a.fileName },
        { id: 0x370e, type: PT_UNICODE, value: a.mimeType },
        { id: 0x3701, type: PT_BINARY, value: a.data },
        { id: 0x3705, type: PT_LONG, value: 1 }, // ATTACH_BY_VALUE
        { id: 0x0e21, type: PT_LONG, value: i }, // attachment number
      ],
      Buffer.alloc(8),
    );
  });

  // Drop the placeholder entry the cfb library adds to new containers.
  CFB.utils.cfb_del(cfb, "/\u0001Sh33tJ5");
  return Buffer.from(CFB.write(cfb, { type: "buffer" }) as Uint8Array);
}
