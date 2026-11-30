import { forwardRef } from 'react';
import type { ComponentPropsWithoutRef } from 'react';

const Link = forwardRef<HTMLAnchorElement, ComponentPropsWithoutRef<'a'>>(function Link(props, ref) {
  return <a {...props} ref={ref} />;
});
export default Link;
