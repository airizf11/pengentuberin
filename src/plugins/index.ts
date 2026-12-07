import { blink } from './blink';
import { expressions } from './expressions';
import { hairPhysics } from './hairPhysics';
import { idleMotion } from './idleMotion';
import { jaw } from './jaw';
import { lipSync } from './lipSync';
import { talkNods } from './talkNods';

/** All built-in plugins. Add a new one here and it shows up in the panel automatically. */
export const builtinPlugins = [idleMotion, talkNods, lipSync, expressions, blink, jaw, hairPhysics];
