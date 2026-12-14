/** Files esbuild inlines into the Lambda bundle (see the loaders in blog-stack.ts). */
declare module '*.html' {
  const text: string;
  export default text;
}
declare module '*.woff2' {
  const bytes: Uint8Array;
  export default bytes;
}
