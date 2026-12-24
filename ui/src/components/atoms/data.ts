/** The data-* hooks every component takes and passes on: the tests find elements by them. */
export type DataProps = { [key: `data-${string}`]: string | number | boolean | undefined };
