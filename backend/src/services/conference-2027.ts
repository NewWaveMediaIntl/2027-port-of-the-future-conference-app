const cacheUrl = 'https://api.portofthefutureconference.com/v0/appdxrtwT01roYQS4';
export const conferenceDays = ['2027-04-12', '2027-04-13', '2027-04-14'] as const;

type Attachment = { PermanentUrl?: string };
type TableRow = { id: string; fields: PublicFields & { Status?: string } };
type Page = { records: TableRow[]; offset?: string };
const pendingRequests = new Map<string, Promise<TableRow[]>>();

function readTable(tableId: string, fields: string[], images = false, status = 'published') {
  const query = new URLSearchParams();
  if (images) query.set('format', 'inject-image');
  query.set('filterByFormula', `LOWER({Status})='${status}'`);
  for (const field of [...fields, 'Status']) query.append('fields[]', field);
  const key = `${cacheUrl}/${tableId}/?${query}`;
  const existing = pendingRequests.get(key);
  if (existing) return existing;

  const pending = (async () => {
    const records: TableRow[] = [];
    const seenOffsets = new Set<string>();
    let offset: string | undefined;
    do {
      const response = await fetch(offset ? `${key}&offset=${encodeURIComponent(offset)}` : key);
      if (!response.ok) throw new Error(`Conference cache request failed (${response.status})`);
      const page: Page = await response.json();
      if (!Array.isArray(page.records)) throw new Error('Invalid conference cache response');
      records.push(...page.records.filter(({ fields }) => fields?.Status?.toLowerCase() === status));
      offset = page.offset;
      if (offset && seenOffsets.has(offset)) throw new Error('Repeated conference cache page offset');
      if (offset) seenOffsets.add(offset);
    } while (offset);
    return records;
  })().finally(() => pendingRequests.delete(key));
  pendingRequests.set(key, pending);
  return pending;
}

type PublicFields = Record<string, string | string[] | Attachment[] | undefined>;

function textField(fields: PublicFields, name: string) {
  const value = fields[name];
  return typeof value === 'string' ? value : '';
}

function imageField(fields: PublicFields, name: string) {
  const value = fields[name];
  const first = Array.isArray(value) ? value[0] : undefined;
  return first && typeof first === 'object' ? first.PermanentUrl ?? '' : '';
}

function links(fields: PublicFields, name: string) {
  const value = fields[name];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

export async function getConferenceSpeakers() {
  const rows = await readTable('tblMPINttEAn67iB6',
    ['FullName', 'First Name', 'Last Name', 'Title', 'Organization', 'Bio', 'LinkedIn', 'Photo'], true);
  return rows.map(({ id, fields }) => ({
    id, Name: textField(fields, 'FullName'),
    'First Name': textField(fields, 'First Name'), 'Last Name': textField(fields, 'Last Name'),
    Title: textField(fields, 'Title'), Organization: textField(fields, 'Organization'),
    Bio: textField(fields, 'Bio'), LinkedIn: textField(fields, 'LinkedIn'),
    Photo: imageField(fields, 'Photo'), Published: true,
  })).filter((speaker) => speaker.Name || speaker['First Name'] || speaker['Last Name']);
}

export async function getConferenceExhibitors() {
  const rows = await readTable('tblX2SsRnrm0QbZXx',
    ['Company', 'Description', 'Website Url', 'LinkedIn Url', 'Facebook Url', 'X Url', 'Logo'], true);
  return rows.map(({ id, fields }) => ({
    id, name: textField(fields, 'Company'), logo: imageField(fields, 'Logo'),
    description: textField(fields, 'Description'), companyUrl: textField(fields, 'Website Url'),
    linkedIn: textField(fields, 'LinkedIn Url'), facebook: textField(fields, 'Facebook Url'),
    x: textField(fields, 'X Url'),
  })).filter((company) => company.name);
}

export async function getConferencePorts() {
  const rows = await readTable('tblsmS3VjW9S9pkPE', ['Port Name', 'Description', 'Website Url', 'Logo'], true);
  return rows.map(({ id, fields }) => ({
    id, name: textField(fields, 'Port Name'), logo: imageField(fields, 'Logo'),
    bio: textField(fields, 'Description'), website: textField(fields, 'Website Url'),
  })).filter((port) => port.name);
}

const eventClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: 'numeric', minute: '2-digit', hour12: true,
});

export async function getConferenceSessions() {
  const [sessions, tracks, speakers] = await Promise.all([
    readTable('tbleU3gJdTA4LLIF3', [
      'Session', 'Date Time', 'Session Description', 'Track', 'Speakers',
      'Panelists', 'Moderators', 'Facilitators', 'Introducers',
    ]),
    readTable('tblIJQUNf3DTPsxx9', ['Track', 'Room'], false, 'publish'),
    readTable('tblMPINttEAn67iB6', ['FullName']),
  ]);
  const tracksById = new Map(tracks.map(({ id, fields }) => [id, fields]));
  const namesById = new Map(speakers.map(({ id, fields }) => [id, textField(fields, 'FullName')]));
  return sessions.flatMap(({ id, fields }) => {
    const title = textField(fields, 'Session');
    const startsAt = Date.parse(textField(fields, 'Date Time'));
    if (!title || Number.isNaN(startsAt)) return [];
    const parts = eventClock.formatToParts(startsAt);
    const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
    const date = conferenceDays.find((day) => day === `${part('year')}-${part('month')}-${part('day')}`);
    if (!date) return [];
    const track = links(fields, 'Track').map((id) => tracksById.get(id)).find(Boolean);
    const speakerIds = new Set(['Speakers', 'Panelists', 'Moderators', 'Facilitators', 'Introducers']
      .flatMap((role) => links(fields, role)));
    return [{
      id, title, date, startsAt,
      speaker: Array.from(speakerIds, (id) => namesById.get(id)).filter(Boolean).join(', '),
      room: track ? textField(track, 'Room') : '',
      type: track ? textField(track, 'Track') : '',
      time: `${part('hour')}:${part('minute')} ${part('dayPeriod')}`,
      description: textField(fields, 'Session Description'),
    }];
  }).sort((a, b) => a.startsAt - b.startsAt || a.title.localeCompare(b.title))
    .map(({ startsAt, ...session }) => session);
}
