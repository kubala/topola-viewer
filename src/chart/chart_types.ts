import {ModelData} from 'topola/model';
import {ColorTarget} from 'topola/toolkit';
import {
  AllowedFont,
  ChartColors,
  Ids,
  Occupations,
  PlaceDisplay,
  SelectionBehavior,
  Sex,
  Titles,
} from '../sidepanel/config/config';
import {IndiInfo} from '../util/gedcom_util';

export type {IndiInfo};

/** Supported chart types. */
export enum ChartType {
  Hourglass,
  Relatives,
  Donatso,
  Fancy,
  Transit,
  List,
}

export interface ChartProps {
  data: ModelData;
  selection: IndiInfo;
  chartType: ChartType;
  onSelection: (indiInfo: IndiInfo) => void;
  onDetailSelection: (indiInfo: IndiInfo) => void;
  freezeAnimation?: boolean;
  colors?: ChartColors;
  colorTarget?: ColorTarget;
  fontFamily?: AllowedFont;
  hideIds?: Ids;
  hideSex?: Sex;
  occupations?: Occupations;
  titles?: Titles;
  placeDisplay?: PlaceDisplay;
  placeCount?: number;
  /** Generations shown above the selected person (undefined: all). */
  generationsUp?: number;
  /** Generations shown below the selected person (undefined: all). */
  generationsDown?: number;
  /** Incremented to expand all the branches collapsed with [-] buttons. */
  expandAllRequest?: number;
  /** What selecting a person does to the hourglass chart. */
  selectionBehavior?: SelectionBehavior;
  /** The person a chart that the selection does not reorder is built around. */
  lockedRoot?: IndiInfo;
  /** Reports the person above, so that it survives a reload. */
  onLockedRootChange?: (root?: IndiInfo) => void;
  /** Called once after the initial layout and SVG render completes. */
  onFirstRender?: () => void;
}
