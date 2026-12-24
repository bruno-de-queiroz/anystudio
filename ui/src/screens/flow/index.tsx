export function Player(props: { scene?: number; onClose: () => void }) {
  return <button type="button" hidden onClick={props.onClose} data-a="endplay" />;
}
