import { FaChevronDown } from 'react-icons/fa6';

import { i18n } from '../../i18n';
import './disclosure.scss';

// Load more / Show less for drawers: expands the controlled region in place.
export default function Disclosure({
  expanded,
  controls,
  onToggle,
}: {
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <div className="disclosure">
      <button
        type="button"
        className="disclosure__button"
        aria-expanded={expanded}
        aria-controls={controls}
        onClick={onToggle}
      >
        <span>
          {expanded ? i18n.t('ui.show_less') : i18n.t('ui.load_more')}
        </span>
        <FaChevronDown
          className="disclosure__chevron"
          aria-hidden="true"
          focusable="false"
        />
      </button>
    </div>
  );
}
