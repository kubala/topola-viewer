import {Text} from '@mantine/core';
import flatMap from 'array.prototype.flatmap';
import {GedcomEntry} from 'parse-gedcom';
import {FormattedMessage, IntlShape, useIntl} from 'react-intl';
import {parseGedcomDate} from 'topola/gedcom';
import {DateOrRange} from 'topola/model';
import {calcAge} from '../../util/age_util';
import {compareDates, formatDateOrRange} from '../../util/date_util';
import {
  dereference,
  GedcomData,
  getData,
  getFileName,
  getImageFileEntry,
  getNonImageFileEntry,
  mapToSource,
  pointerToId,
  resolveDate,
  resolveFileUrl,
  resolveType,
  Source,
} from '../../util/gedcom_util';
import {
  Coordinates,
  getPlaceCoordinates,
  googleMapsUrl,
} from '../../util/place_util';
import {FileEntry} from './additional-files';
import {EventExtras, Image} from './event-extras';
import {PersonLink} from './person-link';
import {TranslatedTag} from './translated-tag';

interface Props {
  gedcom: GedcomData;
  indi: string;
  entries: GedcomEntry[];
  images?: Map<string, string>;
}

interface EventData {
  tag: string;
  type?: string;
  date?: DateOrRange;
  age?: string;
  gedcomDate?: string;
  personLink?: GedcomEntry;
  relation?: string;
  place?: string[];
  placeCoords?: Coordinates;
  images?: Image[];
  files?: FileEntry[];
  notes?: string[][];
  sources?: Source[];
  indi: string;
}

const BIRTH_EVENT_TAGS = ['BIRT'];
const INDI_EVENT_TAGS = [
  'ADOP',
  'BAPM',
  'BARM',
  'BASM',
  'BLES',
  'CENS',
  'CHR',
  'CHRA',
  'CONF',
  'EDUC',
  'EMIG',
  'EVEN',
  'FAMS',
  'FCOM',
  'GRAD',
  'IMMI',
  'NATU',
  'ORDN',
  'PROP',
  'RESI',
  'RETI',
  'WILL',
  '_DEG',
  '_ELEC',
  '_MDCL',
  '_MILT',
];

const FAMILY_EVENT_TAGS = [
  'ANUL',
  'CENS',
  'DIV',
  'DIVF',
  'ENGA',
  'EVEN',
  'MARB',
  'MARC',
  'MARL',
  'MARR',
  'MARS',
];
const LIFE_EVENT_TAGS = [...INDI_EVENT_TAGS, ...FAMILY_EVENT_TAGS];
const DEATH_EVENT_TAGS = ['DEAT'];
const AFTER_DEATH_EVENT_TAGS = ['BURI', 'CREM', 'PROB'];
const SORTED_EVENT_TYPE_GROUPS = [
  BIRTH_EVENT_TAGS,
  LIFE_EVENT_TAGS,
  DEATH_EVENT_TAGS,
  AFTER_DEATH_EVENT_TAGS,
];

export const ALL_SUPPORTED_EVENT_TYPES = [
  ...BIRTH_EVENT_TAGS,
  ...LIFE_EVENT_TAGS,
  ...DEATH_EVENT_TAGS,
  ...AFTER_DEATH_EVENT_TAGS,
];

function EventHeader(props: {event: EventData}) {
  const intl = useIntl();
  return (
    <div className="item-header">
      <Text
        span
        className="header"
        fw={700}
        style={{
          fontSize: '15px',
          lineHeight: 1.2857,
          color: 'rgba(0, 0, 0, 0.87)',
        }}
      >
        <TranslatedTag tag={getEventTitle(props.event)} />
      </Text>
      {props.event.date ? (
        <Text
          span
          className="header sub"
          fw={700}
          style={{
            fontSize: '12px',
            lineHeight: 1.2,
            color: 'rgba(0, 0, 0, 0.87)',
            textAlign: 'right',
          }}
        >
          {formatDateOrRange(props.event.date, intl)}
        </Text>
      ) : null}
    </div>
  );
}

function getEventTitle(event: EventData) {
  if (event.tag === 'EVEN' && event.type) {
    return event.type;
  }
  return event.tag;
}

function getSpouse(indi: string, familyEntry: GedcomEntry, gedcom: GedcomData) {
  const spouseReference = familyEntry.tree
    .filter((familySubEntry) => ['WIFE', 'HUSB'].includes(familySubEntry.tag))
    .find((familySubEntry) => !familySubEntry.data.includes(indi));

  if (!spouseReference) {
    return undefined;
  }
  return dereference(spouseReference, gedcom, (gedcom) => gedcom.indis);
}

function eventPlace(entry: GedcomEntry) {
  const place = entry.tree.find((subEntry) => subEntry.tag === 'PLAC');
  return place?.data ? getData(place) : undefined;
}

function eventPlaceCoords(entry: GedcomEntry): Coordinates | undefined {
  const place = entry.tree.find((subEntry) => subEntry.tag === 'PLAC');
  return place ? getPlaceCoordinates(place) : undefined;
}

function eventImages(
  entry: GedcomEntry,
  gedcom: GedcomData,
  images?: Map<string, string>,
): Image[] {
  const result: Image[] = [];
  entry.tree
    .filter((subEntry) => 'OBJE' === subEntry.tag)
    .forEach((objectEntryReference) => {
      const objectEntry = dereference(
        objectEntryReference,
        gedcom,
        (gedcom) => gedcom.other,
      );
      const fileEntry = getImageFileEntry(objectEntry);
      if (fileEntry) {
        result.push({
          url: resolveFileUrl(fileEntry.data, images),
          filename: getFileName(fileEntry) || '',
        });
      }
    });
  return result;
}

function eventFiles(
  entry: GedcomEntry,
  gedcom: GedcomData,
  images?: Map<string, string>,
): FileEntry[] {
  const result: FileEntry[] = [];
  entry.tree
    .filter((subEntry) => 'OBJE' === subEntry.tag)
    .forEach((objectEntryReference) => {
      const objectEntry = dereference(
        objectEntryReference,
        gedcom,
        (gedcom) => gedcom.other,
      );
      const fileEntry = getNonImageFileEntry(objectEntry);
      if (fileEntry) {
        result.push({
          url: resolveFileUrl(fileEntry.data, images),
          filename: getFileName(fileEntry),
          titl: objectEntry.tree.find((entry) => entry.tag === 'TITL')?.data,
        });
      }
    });
  return result;
}

function eventSources(
  entry: GedcomEntry,
  gedcom: GedcomData,
  images?: Map<string, string>,
): Source[] {
  return entry.tree
    .filter((subEntry) => 'SOUR' === subEntry.tag)
    .map((sourceEntryReference) =>
      mapToSource(sourceEntryReference, gedcom, images),
    );
}

function eventNotes(entry: GedcomEntry, gedcom: GedcomData): string[][] {
  const externalNotes = entry.tree
    .filter((subEntry) => subEntry.tag === 'NOTE')
    .map((note) => dereference(note, gedcom, (gedcom) => gedcom.other));

  //for generic 'EVEN' tag 'TYPE is mandatory and is part of the header, for other types it can be worth it to display it as a note
  const type =
    entry.tag !== 'EVEN'
      ? entry.tree.filter((subEntry) => subEntry.tag === 'TYPE')
      : [];

  //entry.data contains event description, so it's also displayed in notes section
  return (
    [entry, ...type, ...externalNotes]
      .filter((entry) => !!entry.data)
      /* In Gedcom 'Y' only indicates event occurred, but it doesn't contain any valuable information
      like place, date or description, so it should be omitted when fetching entry data. */
      .filter((entry) => entry.data !== 'Y')
      .map((note) => getData(note))
  );
}

function toEvent(
  entry: GedcomEntry,
  gedcom: GedcomData,
  indi: string,
  intl: IntlShape,
  images?: Map<string, string>,
): EventData[] {
  if (entry.tag === 'FAMS') {
    return toFamilyEvents(entry, gedcom, indi, images);
  }
  return toIndiEvent(entry, gedcom, indi, intl, images);
}

function toIndiEvent(
  entry: GedcomEntry,
  gedcom: GedcomData,
  indi: string,
  intl: IntlShape,
  images?: Map<string, string>,
): EventData[] {
  const date = resolveDate(entry) || null;
  return [
    {
      tag: entry.tag,
      date: date ? parseGedcomDate(date.data) : undefined,
      gedcomDate: date?.data,
      type: resolveType(entry),
      place: eventPlace(entry),
      placeCoords: eventPlaceCoords(entry),
      images: eventImages(entry, gedcom, images),
      files: eventFiles(entry, gedcom, images),
      notes: eventNotes(entry, gedcom),
      sources: eventSources(entry, gedcom, images),
      indi: indi,
    },
  ];
}

function toFamilyEvents(
  entry: GedcomEntry,
  gedcom: GedcomData,
  indi: string,
  images?: Map<string, string>,
): EventData[] {
  const family = dereference(entry, gedcom, (gedcom) => gedcom.fams);
  return flatMap(FAMILY_EVENT_TAGS, (tag) =>
    family.tree.filter((entry) => entry.tag === tag),
  ).map((familyEvent) => {
    const date = resolveDate(familyEvent) || null;
    return {
      tag: familyEvent.tag,
      date: date ? parseGedcomDate(date.data) : undefined,
      gedcomDate: date?.data,
      type: resolveType(familyEvent),
      personLink: getSpouse(indi, family, gedcom),
      place: eventPlace(familyEvent),
      placeCoords: eventPlaceCoords(familyEvent),
      images: eventImages(familyEvent, gedcom, images),
      files: eventFiles(familyEvent, gedcom, images),
      notes: eventNotes(familyEvent, gedcom),
      sources: eventSources(familyEvent, gedcom, images),
      indi: indi,
    };
  });
}

const RELATION_MESSAGES: {[key: string]: {id: string; text: string}} = {
  father: {id: 'family.father', text: 'Father'},
  mother: {id: 'family.mother', text: 'Mother'},
  husband: {id: 'family.husband', text: 'Husband'},
  wife: {id: 'family.wife', text: 'Wife'},
  child: {id: 'family.child', text: 'Child'},
};

function Relation(props: {relation: string}) {
  const message = RELATION_MESSAGES[props.relation];
  return (
    <>
      <FormattedMessage id={message.id} defaultMessage={message.text} />
      {': '}
    </>
  );
}

/** Returns birth and death events of parents, spouses and children. */
function getImmediateFamilyEvents(
  gedcom: GedcomData,
  indi: string,
  intl: IntlShape,
  images?: Map<string, string>,
): EventData[] {
  const person = gedcom.indis[indi];
  if (!person) {
    return [];
  }
  const relatives: {id: string; relation: string}[] = [];
  const addMembers = (
    famId: string,
    roles: {[tag: string]: string},
    exceptSelf: boolean,
  ) => {
    const family = gedcom.fams[famId];
    if (!family || family.tag !== 'FAM') {
      return;
    }
    family.tree.forEach((sub) => {
      const relation = roles[sub.tag];
      const id = pointerToId(sub.data);
      if (relation && gedcom.indis[id] && !(exceptSelf && id === indi)) {
        relatives.push({id, relation});
      }
    });
  };
  person.tree.forEach((sub) => {
    if (sub.tag === 'FAMC') {
      addMembers(pointerToId(sub.data), {HUSB: 'father', WIFE: 'mother'}, true);
    } else if (sub.tag === 'FAMS') {
      addMembers(
        pointerToId(sub.data),
        {HUSB: 'husband', WIFE: 'wife', CHIL: 'child'},
        true,
      );
    }
  });

  const lifeDate = (tags: string[]) =>
    person.tree
      .filter((entry) => tags.includes(entry.tag))
      .map((entry) => resolveDate(entry))
      .flatMap((date) => (date ? [parseGedcomDate(date.data)] : []))[0];
  const birthDate = lifeDate(BIRTH_EVENT_TAGS);
  const deathDate = lifeDate(DEATH_EVENT_TAGS);
  const isInLifetime = (date: DateOrRange) =>
    (!birthDate || compareDates(date, birthDate) >= 0) &&
    (!deathDate || compareDates(date, deathDate) <= 0);

  const seen = new Set<string>();
  const result: EventData[] = [];
  relatives.forEach(({id, relation}) => {
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    const relative = gedcom.indis[id];
    relative.tree
      .filter((entry) => ['BIRT', 'DEAT'].includes(entry.tag))
      .forEach((entry) => {
        const event = toIndiEvent(entry, gedcom, id, intl, images)[0];
        if (!event.date || !isInLifetime(event.date)) {
          return;
        }
        result.push({...event, personLink: relative, relation});
      });
  });
  return result.sort((a, b) => compareDates(a.date, b.date));
}

/**
 * Inserts the dated events of relatives into the person's own events so that
 * they appear in chronological order, leaving the own events' order intact.
 */
function mergeEvents(own: EventData[], relatives: EventData[]): EventData[] {
  const result = [...own];
  relatives.forEach((relEvent) => {
    const index = result.findIndex(
      (e) => e.date && compareDates(e.date, relEvent.date) > 0,
    );
    if (index === -1) {
      result.push(relEvent);
    } else {
      result.splice(index, 0, relEvent);
    }
  });
  return result;
}

function Event(props: {event: EventData}) {
  return (
    <div className="item">
      <div className="content">
        <EventHeader event={props.event} />
        {!!props.event.age && (
          <div
            style={{
              fontSize: '14px',
              lineHeight: 1,
              color: 'rgba(0, 0, 0, 0.6)',
              margin: '0 0 7px 0',
            }}
          >
            {props.event.age}
          </div>
        )}
        {!!props.event.personLink && (
          <div>
            {!!props.event.relation && (
              <Relation relation={props.event.relation} />
            )}
            <PersonLink person={props.event.personLink} />
          </div>
        )}
        {!!props.event.place && (
          <div
            style={{
              fontSize: '14px',
              lineHeight: 1.4285,
              color: 'rgba(0, 0, 0, 0.87)',
            }}
          >
            {props.event.placeCoords ? (
              <a
                href={googleMapsUrl(props.event.placeCoords)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {props.event.place}
              </a>
            ) : (
              props.event.place
            )}
          </div>
        )}
        <EventExtras
          images={props.event.images}
          notes={props.event.notes}
          sources={props.event.sources}
          indi={props.event.indi}
          files={props.event.files}
        />
      </div>
    </div>
  );
}

export function Events(props: Props) {
  const intl = useIntl();

  const ownEvents = flatMap(SORTED_EVENT_TYPE_GROUPS, (eventTypeGroup) =>
    props.entries
      .filter((entry) => eventTypeGroup.includes(entry.tag))
      .map((eventEntry) =>
        toEvent(eventEntry, props.gedcom, props.indi, intl, props.images),
      )
      .flatMap((events) => events)
      .sort((event1, event2) => compareDates(event1.date, event2.date)),
  );
  const events = mergeEvents(
    ownEvents,
    getImmediateFamilyEvents(props.gedcom, props.indi, intl, props.images),
  );
  const birthDate = props.gedcom.indis[props.indi]?.tree
    .filter((entry) => BIRTH_EVENT_TAGS.includes(entry.tag))
    .map((entry) => resolveDate(entry))
    .find((date) => !!date);
  if (birthDate) {
    events.forEach((event) => {
      // The person's own birth would always be age 0.
      if (event.gedcomDate && !(event.tag === 'BIRT' && !event.relation)) {
        event.age = calcAge(birthDate.data, event.gedcomDate, intl);
      }
    });
  }
  if (events.length) {
    return (
      <>
        {events.map((event, index) => (
          <Event event={event} key={index} />
        ))}
      </>
    );
  }
  return null;
}
