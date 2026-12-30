import {Tabs} from '@mantine/core';
import {IconArrowLeft, IconArrowRight} from '@tabler/icons-react';
import {useCallback, useEffect, useState} from 'react';
import {useIntl} from 'react-intl';
import {TopolaData} from '../util/gedcom_util';
import {Config, ConfigPanel} from './config/config';
import {CollapsedDetails} from './details/collapsed-details';
import {Details} from './details/details';

const MIN_WIDTH = 280;
const DEFAULT_WIDTH = 350;
const STORAGE_KEY = 'sidePanelWidth';

function maxWidth() {
  return Math.max(MIN_WIDTH, Math.floor(window.innerWidth * 0.7));
}

function clampWidth(width: number) {
  return Math.min(maxWidth(), Math.max(MIN_WIDTH, width));
}

function loadWidth() {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    if (stored) return clampWidth(stored);
  } catch {
    // Ignore storage errors.
  }
  return DEFAULT_WIDTH;
}

interface SidePanelProps {
  data: TopolaData;
  selectedIndiId: string;
  config: Config;
  onConfigChange: (patch: Partial<Config>) => void;
  onExpandAll?: () => void;
  showSelectionBehavior?: boolean;
  expanded: boolean;
  onToggle: () => void;
}

export function SidePanel({
  data,
  selectedIndiId,
  config,
  onConfigChange,
  onExpandAll,
  showSelectionBehavior,
  expanded,
  onToggle,
}: SidePanelProps) {
  const intl = useIntl();
  const [width, setWidth] = useState(loadWidth);

  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-width', `${width}px`);
    try {
      localStorage.setItem(STORAGE_KEY, String(width));
    } catch {
      // Ignore storage errors.
    }
  }, [width]);

  const onResizeStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) =>
      setWidth(clampWidth(window.innerWidth - ev.clientX));
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }, []);

  return (
    <div id="sidebar" className={expanded ? 'wide' : 'very thin'}>
      {expanded ? (
        <div
          id="sideResizer"
          role="separator"
          aria-orientation="vertical"
          onPointerDown={onResizeStart}
          onDoubleClick={() => setWidth(DEFAULT_WIDTH)}
        />
      ) : null}
      {expanded ? (
        <Tabs id="sideTabs" defaultValue="info" variant="outline" radius={4}>
          <Tabs.List style={{paddingLeft: 60, height: 43}}>
            <Tabs.Tab value="info">
              {intl.formatMessage({
                id: 'tab.info',
                defaultMessage: 'Info',
              })}
            </Tabs.Tab>
            <Tabs.Tab value="settings">
              {intl.formatMessage({
                id: 'tab.settings',
                defaultMessage: 'Settings',
              })}
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="info" style={{height: 'calc(100% - 43px)'}}>
            <Details
              gedcom={data.gedcom}
              indi={selectedIndiId}
              config={config}
              images={data.images}
            />
          </Tabs.Panel>
          <Tabs.Panel value="settings" style={{height: 'calc(100% - 43px)'}}>
            <ConfigPanel
              gedcom={data.gedcom}
              config={config}
              onChange={onConfigChange}
              onExpandAll={onExpandAll}
              showSelectionBehavior={showSelectionBehavior}
            />
          </Tabs.Panel>
        </Tabs>
      ) : (
        <CollapsedDetails gedcom={data.gedcom} indi={selectedIndiId} />
      )}
      <button
        id="sideToggle"
        onClick={() => onToggle()}
        aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        {expanded ? (
          <IconArrowRight size={20} stroke={2.5} color="rgba(0, 0, 0, 0.6)" />
        ) : (
          <IconArrowLeft size={20} stroke={2.5} color="rgba(0, 0, 0, 0.6)" />
        )}
      </button>
    </div>
  );
}
