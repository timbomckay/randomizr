import { css } from "lit";

// Shared reset for every shadow root: page styles don't reach inside, so each
// component adopts this alongside its own styles. Colours and sizes come from
// the custom properties in src/index.css, which do inherit through.
export const base = css`
  :host {
    box-sizing: border-box;
  }

  *,
  ::before,
  ::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0 solid;
  }

  button,
  input {
    font: inherit;
    color: inherit;
    background: transparent;
    letter-spacing: inherit;
  }

  button {
    cursor: pointer;
  }

  ul {
    list-style: none;
  }

  svg {
    fill: currentColor;
    height: 1em;
    width: 1em;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
