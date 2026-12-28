import {Table} from '@mantine/core';
import {useMemo, useState} from 'react';
import {FormattedMessage, useIntl} from 'react-intl';
import {DateOrRange, ModelData, PersonRecord} from 'topola/model';
import {formatDateOrRange} from './util/date_util';
import {IndiInfo} from './util/gedcom_util';

export interface PersonListProps {
  data: ModelData;
  selectedIndiId?: string;
  /** Called when a person is clicked; opens the details panel. */
  onDetailSelection: (indiInfo: IndiInfo) => void;
}

type SortKey = 'name' | 'birth' | 'death';

function getName(indi: PersonRecord): string {
  return [indi.lastName, indi.firstName].filter((x) => !!x).join(', ');
}

/** Converts a date or range to a number that sorts chronologically. */
function dateSortKey(dateOrRange: DateOrRange | undefined): number | undefined {
  const date =
    dateOrRange?.date ||
    dateOrRange?.dateRange?.from ||
    dateOrRange?.dateRange?.to;
  if (!date?.year) {
    return undefined;
  }
  return date.year * 10000 + (date.month || 0) * 100 + (date.day || 0);
}

/** A sortable table of all people with their name and birth/death dates. */
export function PersonList(props: PersonListProps) {
  const intl = useIntl();
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [ascending, setAscending] = useState(true);

  const rows = useMemo(() => {
    const direction = ascending ? 1 : -1;
    const keyOf = (indi: PersonRecord): number | undefined => {
      switch (sortKey) {
        case 'birth':
          return dateSortKey(indi.birth);
        case 'death':
          return dateSortKey(indi.death);
        default:
          return undefined;
      }
    };
    return [...props.data.indis].sort((a, b) => {
      const keyA = keyOf(a);
      const keyB = keyOf(b);
      if (keyA !== keyB) {
        // People without a date always go last, regardless of direction.
        if (keyA === undefined) return 1;
        if (keyB === undefined) return -1;
        return (keyA - keyB) * direction;
      }
      return getName(a).localeCompare(getName(b)) * direction;
    });
  }, [props.data, sortKey, ascending]);

  function header(key: SortKey, label: React.ReactNode) {
    return (
      <Table.Th
        style={{cursor: 'pointer', userSelect: 'none'}}
        onClick={() => {
          if (key === sortKey) {
            setAscending(!ascending);
          } else {
            setSortKey(key);
            setAscending(true);
          }
        }}
      >
        {label}
        {key === sortKey ? (ascending ? ' ▲' : ' ▼') : null}
      </Table.Th>
    );
  }

  return (
    <div
      data-testid="person-list"
      style={{height: '100%', width: '100%', overflow: 'auto'}}
    >
      <Table stickyHeader highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            {header(
              'name',
              <FormattedMessage id="list.name" defaultMessage="Name" />,
            )}
            {header(
              'birth',
              <FormattedMessage
                id="list.birth"
                defaultMessage="Date of birth"
              />,
            )}
            {header(
              'death',
              <FormattedMessage
                id="list.death"
                defaultMessage="Date of death"
              />,
            )}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((indi) => (
            <Table.Tr
              key={indi.id}
              style={{cursor: 'pointer'}}
              bg={
                indi.id === props.selectedIndiId
                  ? 'var(--mantine-primary-color-light)'
                  : undefined
              }
              onClick={() =>
                props.onDetailSelection({id: indi.id, generation: 0})
              }
            >
              <Table.Td>{getName(indi)}</Table.Td>
              <Table.Td>{formatDateOrRange(indi.birth, intl)}</Table.Td>
              <Table.Td>{formatDateOrRange(indi.death, intl)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </div>
  );
}
