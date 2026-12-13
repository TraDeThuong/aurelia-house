import { createGlobalStyle } from "styled-components";

const GlobalStyles = createGlobalStyle`
  :root {
    --font-display: "Cormorant Garamond", Georgia, serif;
    --font-sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
    --font-mono: "Sono", monospace;

    &, &.light-mode {
      /* Light Mode Luxury Palette: #F5F0E8 / #E7DCCB / #C3A77D / #77624D / #30271F */
      --color-grey-0: #FAF7F2;
      --color-grey-50: #F5F0E8;
      --color-grey-100: #E7DCCB;
      --color-grey-200: #DFD2BE;
      --color-grey-300: #CCB99D;
      --color-grey-400: #9E8B74;
      --color-grey-500: #77624D;
      --color-grey-600: #5B4A3A;
      --color-grey-700: #30271F;
      --color-grey-800: #261E18;
      --color-grey-900: #1B1510;

      --color-brand-50: #FBF8F3;
      --color-brand-100: #F2E9DA;
      --color-brand-200: #E7DCCB;
      --color-brand-500: #C3A77D;
      --color-brand-600: #B39262;
      --color-brand-700: #8E7146;
      --color-brand-800: #77624D;
      --color-brand-900: #30271F;

      /* Harmonized editorial semantic tones */
      --color-blue-100: #E6ECEF;
      --color-blue-700: #2E5266;
      --color-green-100: #E5EFE6;
      --color-green-700: #2D5A3C;
      --color-yellow-100: #F3E9D2;
      --color-yellow-700: #875F1E;
      --color-silver-100: #E7DCCB;
      --color-silver-700: #5B4A3A;
      --color-indigo-100: #ECE4D7;
      --color-indigo-700: #77624D;

      --color-red-100: #F5E1DE;
      --color-red-700: #9E342D;
      --color-red-800: #7D241E;

      --backdrop-color: rgba(48, 39, 31, 0.35);

      --shadow-sm: 0 1px 2px rgba(48, 39, 31, 0.05);
      --shadow-md: 0 10px 30px -10px rgba(48, 39, 31, 0.1);
      --shadow-lg: 0 24px 48px -12px rgba(48, 39, 31, 0.18);

      --image-grayscale: 0;
      --image-opacity: 100%;
    }

    &.dark-mode {
      /* Dark Mode Luxury Palette: #211D19 / #302923 / #A88B68 / #C9AE8D / #F5F0E8 */
      --color-grey-0: #2A241F;
      --color-grey-50: #211D19;
      --color-grey-100: #302923;
      --color-grey-200: #3E352D;
      --color-grey-300: #52463B;
      --color-grey-400: #8A7A68;
      --color-grey-500: #A89682;
      --color-grey-600: #C9AE8D;
      --color-grey-700: #F5F0E8;
      --color-grey-800: #F9F6F0;
      --color-grey-900: #FFFFFF;

      --color-brand-50: #211D19;
      --color-brand-100: #3A3128;
      --color-brand-200: #514436;
      --color-brand-500: #A88B68;
      --color-brand-600: #C9AE8D;
      --color-brand-700: #DFC7A9;
      --color-brand-800: #E7DCCB;
      --color-brand-900: #F5F0E8;

      /* Harmonized dark semantic tones */
      --color-blue-100: #223039;
      --color-blue-700: #A9C9DB;
      --color-green-100: #213327;
      --color-green-700: #A6D3B2;
      --color-yellow-100: #3A2F1D;
      --color-yellow-700: #E5C487;
      --color-silver-100: #383028;
      --color-silver-700: #E7DCCB;
      --color-indigo-100: #393127;
      --color-indigo-700: #C9AE8D;

      --color-red-100: #3F211F;
      --color-red-700: #F2B5B0;
      --color-red-800: #F6CCC8;

      --backdrop-color: rgba(15, 12, 10, 0.65);

      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35);
      --shadow-md: 0 12px 32px -8px rgba(0, 0, 0, 0.45);
      --shadow-lg: 0 24px 52px -12px rgba(0, 0, 0, 0.65);

      --image-grayscale: 5%;
      --image-opacity: 94%;
    }

    --border-radius-tiny: 4px;
    --border-radius-sm: 6px;
    --border-radius-md: 10px;
    --border-radius-lg: 14px;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
    padding: 0;
    margin: 0;
    transition: background-color 0.25s ease, border-color 0.25s ease, color 0.2s ease;
  }

  html {
    font-size: 62.5%;
  }

  body {
    font-family: var(--font-sans);
    background-color: var(--color-grey-50);
    color: var(--color-grey-700);
    min-height: 100vh;
    line-height: 1.55;
    font-size: 1.5rem;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  input,
  button,
  textarea,
  select {
    font: inherit;
    color: inherit;
  }

  button {
    cursor: pointer;
  }

  *:disabled {
    cursor: not-allowed;
  }

  select:disabled,
  input:disabled,
  textarea:disabled {
    background-color: var(--color-grey-100);
    color: var(--color-grey-500);
  }

  input:focus,
  button:focus,
  textarea:focus,
  select:focus {
    outline: 2px solid var(--color-brand-500);
    outline-offset: 1px;
  }

  button:has(svg) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  ul {
    list-style: none;
  }

  p,
  h1,
  h2,
  h3,
  h4,
  h5,
  h6 {
    overflow-wrap: break-word;
    hyphens: auto;
  }

  img {
    max-width: 100%;
    filter: grayscale(var(--image-grayscale)) opacity(var(--image-opacity));
  }

  ::selection {
    background-color: var(--color-brand-500);
    color: var(--color-brand-50);
  }
`;

export default GlobalStyles;
