import { useId } from 'react';

export default function PortalTabs({ label, tabs, selected, onSelect, children }) {
  const id = useId();

  function handleKeyDown(event, index) {
    const last = tabs.length - 1;
    let next;
    switch (event.key) {
      case 'ArrowRight': next = index === last ? 0 : index + 1; break;
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break;
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      default: return;
    }
    event.preventDefault();
    event.currentTarget.parentElement.children[next].focus();
    onSelect(tabs[next].key);
  }

  return <>
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map(({ key, content }, index) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`${id}-tab-${index}`}
          aria-controls={`${id}-panel-${index}`}
          aria-selected={selected === key}
          tabIndex={selected === key ? 0 : -1}
          onClick={() => onSelect(key)}
          onKeyDown={(event) => handleKeyDown(event, index)}
          className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-white px-3 py-2 text-left text-sm font-bold text-ink transition-colors duration-200 hover:border-primary hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-selected:border-primary aria-selected:bg-primary-soft aria-selected:text-primary motion-reduce:transition-none"
        >
          {content}
        </button>
      ))}
    </div>
    {tabs.map(({ key }, index) => (
      <div key={key} role="tabpanel" id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`}
        tabIndex={0} hidden={selected !== key}>
        {selected === key && children}
      </div>
    ))}
  </>;
}
