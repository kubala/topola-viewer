import {Text} from '@mantine/core';
import {GedcomEntry} from 'parse-gedcom';
import {useIntl} from 'react-intl';
import {parseGedcomDate} from 'topola/gedcom';
import {formatDateOrRange} from '../../util/date_util';
import {getData, resolveDate} from '../../util/gedcom_util';
import {MultilineText} from './multiline-text';
import {TranslatedTag} from './translated-tag';

interface Props {
  entries: GedcomEntry[];
}

/** Displays the occupations (OCCU) of a person as a dedicated section. */
export function Occupation(props: Props) {
  const intl = useIntl();

  const lines = props.entries
    .filter((entry) => entry.tag === 'OCCU' && entry.data)
    .map((entry) => {
      const description = getData(entry).join(' ').trim();
      const date = resolveDate(entry);
      const formattedDate = date
        ? formatDateOrRange(parseGedcomDate(date.data), intl)
        : '';
      return formattedDate ? `${description} (${formattedDate})` : description;
    })
    .filter(Boolean);

  if (!lines.length) {
    return null;
  }

  return (
    <div className="item">
      <div className="content">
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
            <TranslatedTag tag="OCCU" />
          </Text>
        </div>
        <MultilineText lines={lines} />
      </div>
    </div>
  );
}
