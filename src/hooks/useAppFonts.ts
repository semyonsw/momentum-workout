/**
 * `useAppFonts()` — may the shell draw yet, as far as the typefaces go?
 *
 * Loads the seven files the app uses (Inter 400–700, Manrope 600–800) and
 * answers true once they are in, once loading has FAILED, or once
 * `FONT_WAIT_MS` has passed — `lib/fonts.fontsSettled` is the rule, and the
 * reason a broken font can cost the typeface but never the app.
 *
 * Each file is imported from its own weight's folder rather than from the
 * package root: the root `index.js` requires all eighteen cuts of each family,
 * and Metro bundles every file a `require` names, used or not.
 */

import { useEffect, useState } from 'react';
import { useFonts } from '@expo-google-fonts/inter/useFonts';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';

import { FONT_WAIT_MS, INTER, MANROPE, fontsSettled } from '../lib/fonts';

/* Keyed by the names `lib/fonts.ts` and `tailwind.config.js` draw with. */
const FILES = {
  [INTER[400]]: Inter_400Regular,
  [INTER[500]]: Inter_500Medium,
  [INTER[600]]: Inter_600SemiBold,
  [INTER[700]]: Inter_700Bold,
  [MANROPE[600]]: Manrope_600SemiBold,
  [MANROPE[700]]: Manrope_700Bold,
  [MANROPE[800]]: Manrope_800ExtraBold,
};

export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(FILES);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), FONT_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // Logged, not shown: the app draws in the system face, which is a fine app.
    if (error) console.warn('[fonts] falling back to the system face', error);
  }, [error]);

  return fontsSettled({ loaded, error, timedOut });
}
