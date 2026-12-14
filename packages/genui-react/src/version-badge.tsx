import { VERSION } from '@ligaxai/genui';

/** Placeholder component so the scaffold proves JSX builds, types and renders end to end. */
export function GenUiVersion(): React.JSX.Element {
  return <span data-genui-version={VERSION}>genui {VERSION}</span>;
}
