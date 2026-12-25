// Info: Generator script for the Carbon reference template.
//
// Reads pinned @carbon packages, converts names and values per the plan,
// completes missing keys from the Superloom default template, and writes
// data/white.js, data/g10.js, data/g90.js, data/g100.js.
//
// Each scheme records the default template that completed it: the version, the
// distribution shasum and the revision of this generator's output. A run that
// writes into data/ first compares the installed default with the registry and
// writes nothing on a difference.
//
// Run: node scripts/generate.js [output-dir]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as carbonThemes from '@carbon/themes';
import * as carbonTag from '@carbon/themes/js/generated/component-tokens/tag.js';
import * as carbonButton from '@carbon/themes/js/generated/component-tokens/button.js';
import * as carbonNotification from '@carbon/themes/js/generated/component-tokens/notification.js';
import * as carbonContentSwitcher from '@carbon/themes/js/generated/component-tokens/content-switcher.js';
import * as cType from '@carbon/type';
import * as carbonMotion from '@carbon/motion';
import * as carbonLayout from '@carbon/layout';

import utilsLoader from 'helper-utils';
import debugLoader from 'helper-debug';
import themerLoader from 'helper-themer';
import defaultProfile from 'helper-themer-template-default';
import buildCarbonIcons from './icons-carbon.js';
import buildGridRecipe from './grid-recipe.js';
import { loadDefaultSource, assertCurrentDefault } from './default-source.js';

const here = dirname(fileURLToPath(import.meta.url));
const moduleRoot = resolve(here, '..');
const dataDir = resolve(moduleRoot, 'data');
const outDir = resolve(process.argv[2] || dataDir);

// --- Sources ---------------------------------------------------------------
// The revision of the shape of a generated scheme: raise it when the
// generator writes other fields or other rules for the same sources
const SCHEMA_REVISION = 1;
const THEMES_VERSION = JSON.parse(readFileSync(resolve(moduleRoot, 'node_modules', '@carbon', 'themes', 'package.json'), 'utf8')).version;
const DEFAULT_SOURCE = loadDefaultSource(moduleRoot);

// The committed data is completed from the default that the registry serves
if (outDir === dataDir) {
  assertCurrentDefault(DEFAULT_SOURCE, execFileSync('npm', ['view', DEFAULT_SOURCE.package + '@' + DEFAULT_SOURCE.version, 'dist.shasum'], { encoding: 'utf8' }).trim());
}

// --- Engine setup ---------------------------------------------------------
const Lib = {};
Lib.Utils = utilsLoader(Lib, {});
Lib.Debug = debugLoader(Lib, {});
const Themer = themerLoader(Lib, {});
const contract = Themer.getContract();
const contractKeys = Object.keys(contract.tokens);
const meta = contract.meta;

// --- Icons (v4) -----------------------------------------------------------
// Carbon's own glyphs from the pinned @carbon/icons package, named by the
// committed snapshot scripts/icon-map.json (see scripts/sync-icon-map.js).
const iconMap = JSON.parse(readFileSync(resolve(here, 'icon-map.json'), 'utf8'));
const carbonIcons = buildCarbonIcons(iconMap.icons);
// Carbon's own switch check: @carbon/react 1.115.0 Toggle/Toggle.js draws a
// 6 x 5 path in the checked handle (`toggle/_toggle.scss:134-146`), not a glyph
const SWITCH_CHECKED_INDICATOR = Object.freeze({ icon: true, viewBox: '0 0 6 5', paths: [{ d: 'M2.2 2.7L5 0 6 1 2.2 5 0 2.7 1 1.5z' }] });
const ICONS = Object.assign({}, carbonIcons.tokens, {
  'icon.switch_checked_indicator': SWITCH_CHECKED_INDICATOR
});
const PROVENANCE = {
  schema_revision: SCHEMA_REVISION,
  default_template: DEFAULT_SOURCE,
  icons: {
    package: '@carbon/icons',
    version: carbonIcons.version,
    map_source: iconMap.source,
    map_sha256: iconMap.source_sha256,
    drawings: {
      switch_checked_indicator: '@carbon/react 1.115.0 Toggle/Toggle.js toggle__check'
    }
  }
};

// --- Anatomy (v4): Carbon's shape choices ----------------------------------
const ANATOMY = {
  'anatomy.label': 'above',
  'anatomy.switch_handle': 'fixed',
  'anatomy.status_marker': 'bar_icon',
  'anatomy.dialog_actions': 'stretched',
  // v8: a field action is a square of the field's height flush with the
  // frame's end (census PasswordInput, _text-input.scss `aspect-ratio:1`)
  'anatomy.field_action': 'square',
  // v8 metrics amendment (slider/_slider.scss): the focus indication is
  // box shadows inside the thumb's edge, not an outline ring
  'anatomy.slider_focus': 'inset',
  'anatomy.slider_disabled_paint': 'independent',
  // @carbon/styles 1.115.0 button/_mixins.scss caps padding-block at the lg
  // height's (--temp-padding-block-max), so xl and 2xl keep the label at the top
  'anatomy.button_label': 'top',
  // v6: Carbon's shape choices. A text area's counter sits in the label row
  // (@carbon/react TextArea), the toggle shows its On/Off text, an
  // indeterminate progress is a gradient sweep (`progress-bar/_progress-bar.scss`),
  // the tab indicator spans the full tab (`tabs/_tabs.scss`), and a modal shows
  // its close button
  'anatomy.field_counter': 'label',
  'anatomy.switch_state_text': 'shown',
  'anatomy.switch_edge': 'border',
  'anatomy.progress_indeterminate': 'sweep',
  'anatomy.tab_indicator': 'full',
  'anatomy.dialog_close': 'shown',
  'anatomy.dialog_label': 'shown',
  // A selected list item draws its checkmark (`list-box/_list-box.scss:877`,
  // `.cds--list-box__menu-item__selected-icon`)
  'anatomy.list_selected_mark': 'shown',
  'anatomy.menu_icon_seat': 'shared',
  // The counter prints "4/100" (`text-area` renders the count against the limit)
  'anatomy.field_counter_format': 'tight',
  // v7: a spinner that rotates whole, the filter tag's circular close
  // affordance, and a selectable tag that marks selection by its inverse
  // fill, not a checkmark
  'anatomy.loading_motion': 'spin',
  'anatomy.tag_close': 'circle',
  'anatomy.tag_selected_mark': 'hidden',
  // v7 batch 6 B3 amendment: the primary draws the interactive tag's
  // outline as a layout border
  'anatomy.tag_interactive_outline': 'border',
  // v9 (D32): the primary reference's anatomy - drawn widgets on a solid
  // surface, button overflow, a short separator, no selected mark, the
  // connector and the scroll fade drawn
  'anatomy.toggle_widget': 'drawn',
  'anatomy.date_picker_widget': 'drawn',
  'anatomy.time_picker_widget': 'drawn',
  'anatomy.surface_material': 'solid',
  'anatomy.tab_overflow': 'buttons',
  'anatomy.content_switcher_separator': 'short',
  'anatomy.content_switcher_selected_mark': 'hidden',
  'anatomy.overflow_menu_connector': 'shown',
  'anatomy.dialog_scroll_fade': 'shown',
  // v13 amendment 1: the theme draws the action sheet
  'anatomy.action_sheet_widget': 'drawn'
};

// --- Variants (v9): Carbon Mobile's own touch set ------------------------
// The census of milestone 5 measured the mobile components. The mobile
// Menu inherits the 48px option row through `menu_item_height` ->
// `list_item_height` -> `option_height`, so no menu pin is needed. Carbon's
// mobile apps run `platform.ios` or `platform.android`; `form.compact` and
// `form.medium` carry the same touch set plus the per-form cells measured
// for them (`v9-adaptive-contract.md` section 4). The platform variants
// carry only the widget pins (`v9-adaptive-contract.md` section 2): the
// touch set belongs to the form axis, so an `expanded` iPad keeps web sizes.
const VARIANT_TOUCH_PINS = {
  'control.target_min': 48,
  'control.field_height': 48,
  'control.checkbox_size': 20,
  'control.radio_size': 20,
  'control.tag_height': 32,
  'control.option_height': 48,
  'control.menu_item_height': 48,
  'control.checkbox_group_gap': 28,
  'control.radio_group_gap_vertical': 28,
  'type.selection_label': '{type.body01}'
};
const VARIANTS = Object.freeze({
  // iOS hands every picker and the action sheet to the OS (D25;
  // `ActionSheet/index.tsx:177-179`); Android the toggle only
  'platform.ios': Object.freeze({
    tokens: {
      'anatomy.toggle_widget': 'system',
      'anatomy.date_picker_widget': 'system',
      'anatomy.time_picker_widget': 'system',
      'anatomy.action_sheet_widget': 'system'
    }
  }),
  'platform.android': Object.freeze({
    tokens: {
      'anatomy.toggle_widget': 'system'
    }
  }),
  'form.compact': Object.freeze({
    tokens: Object.assign({}, VARIANT_TOUCH_PINS, {
      'control.file_uploader_name_max_width': 216,
      'control.breadcrumb_stacked_item_min_height': '{control.target_min}',
      'control.side_nav_link_height': '{control.target_min}',
      'control.structured_list_row_min_height': '{control.target_min}',
      'control.header_side_nav_item_min_height': '{control.target_min}',
      'control.notification_action_close_clearance': '{control.icon_button_size}'
    })
  }),
  'form.medium': Object.freeze({
    tokens: Object.assign({}, VARIANT_TOUCH_PINS, {
      'control.dialog_width_ratio': 0.84,
      'control.dialog_width_ratio_xs': 0.48,
      'control.dialog_width_ratio_sm': 0.6,
      'control.dialog_width_ratio_lg': 0.96,
      'control.dialog_height_ratio': 0.9,
      'control.dialog_height_ratio_xs': 0.48,
      'control.dialog_height_ratio_sm': 0.72,
      'control.dialog_height_ratio_lg': 0.96,
      'control.notification_inline_width': 608,
      'control.breadcrumb_stacked_item_min_height': '{control.target_min}',
      'control.side_nav_link_height': '{control.target_min}',
      'control.structured_list_row_min_height': '{control.target_min}',
      'control.header_side_nav_item_min_height': '{control.target_min}',
      'control.notification_action_close_clearance': '{control.icon_button_size}'
    })
  })
});
const PROVENANCE_VARIANTS = {
  'platform.ios': 'carbon_primary: @carbon/react-native 9.0.7 src/ (raw-carbon-mobile-variant.md)',
  'platform.android': 'carbon_primary: @carbon/react-native 9.0.7 src/ (raw-carbon-mobile-variant.md)',
  'form.compact': 'carbon_primary @carbon/react-native touch set + carbon_primary `file-uploader/_file-uploader.scss` name width, the target floor over `breadcrumb/_breadcrumb.scss:25-33` , `notification/_actionable-notification.scss:570-615` , `ui-shell/side-nav/_side-nav.scss:314-358` and `structured-list/_structured-list.scss:40-45` (decision 62)',
  'form.medium': 'carbon_primary @carbon/react-native touch set + carbon_primary `modal/_modal.scss:80-264`, `notification/_inline-notification.scss:25-51`, the target floor over `breadcrumb/_breadcrumb.scss:25-33` , `notification/_actionable-notification.scss:570-615` , `ui-shell/side-nav/_side-nav.scss:314-358` and `structured-list/_structured-list.scss:40-45` (decision 62)',
  not_applied: 'control.radio_dot_size (the mobile radio is a 20px glyph; no source states its dot), field padding 18/16 (horizontal web anatomy kept), Toggle track/thumb (OS-native, D25 system widget)'
};
PROVENANCE.variants = PROVENANCE_VARIANTS;

// --- Role grid (v5 amendment) -------------------------------------------
const GRID_RECIPE = buildGridRecipe(contract.grid);

// --- Name conversion: Carbon camelCase -> Superloom snake_case -----------
function toSnake (carbonName) {

  // Return the snake_case name
  return carbonName
    .replace(/([A-Z])/g, '_$1')
    .replace(/(\d+)/g, '_$1')
    .toLowerCase()
    .replace(/^_/, '');
}

// Manual overrides where the mechanical rule is ambiguous.
const SNAKE_OVERRIDES = {
  'size_2_x_large': 'size_2xlarge',
  'size_x_small': 'size_xsmall',
  'size_x_large': 'size_xlarge',
  'size_2_xl': 'size_2xl'
};

function superloomName (carbonName) {

  // Convert the name
  let snake = toSnake(carbonName);

  // Apply the override
  if (SNAKE_OVERRIDES[snake]) {
    snake = SNAKE_OVERRIDES[snake];
  }
  // Return the resolved name
  return snake;
}

// Type tokens have a special naming rule (Section 5.4):
// single-word names keep the digit pair attached (body01, not body_01),
// multi-word names get underscores (body_compact_01).
function typeSuperloomName (carbonName) {

  // Convert multi-word names
  if (/[A-Z]/.test(carbonName)) {
    return toSnake(carbonName);
  }
  // Return the lowered name
  return carbonName.toLowerCase();
}

// --- Build Carbon -> Superloom key map -----------------------------------
// Color tokens from @carbon/themes (flat object) + component tokens
const CARBON_SCHEMES = {
  white: carbonThemes.white,
  g10: carbonThemes.g10,
  g90: carbonThemes.g90,
  g100: carbonThemes.g100
};

const SCHEME_POLARITY = {
  white: 'light',
  g10: 'light',
  g90: 'dark',
  g100: 'dark'
};

// Component tokens (same across all schemes)
const COMPONENT_TOKENS = {};
for (const [k, v] of Object.entries(carbonTag)) {
  COMPONENT_TOKENS[k] = v;
}
for (const [k, v] of Object.entries(carbonButton)) {
  COMPONENT_TOKENS[k] = v;
}
for (const [k, v] of Object.entries(carbonNotification)) {
  COMPONENT_TOKENS[k] = v;
}

// Build color token map: superloomKey -> carbonKey (only keys in the contract)
const contractKeySet = {};
for (const k of contractKeys) {
  contractKeySet[k] = true;
}

const COLOR_MAP = {};
for (const carbonKey of Object.keys(CARBON_SCHEMES.white)) {
  const sKey = 'color.' + superloomName(carbonKey);

  // Keep the contract color keys
  if (contractKeySet[sKey]) {
    COLOR_MAP[sKey] = carbonKey;
  }
}
for (const carbonKey of Object.keys(COMPONENT_TOKENS)) {
  const sKey = 'color.' + superloomName(carbonKey);

  // Keep the contract component keys
  if (contractKeySet[sKey]) {
    COLOR_MAP[sKey] = carbonKey;
  }
}

// Layout token maps
const SPACING_MAP = {};
for (let i = 1; i <= 13; i++) {
  const num = String(i).padStart(2, '0');
  SPACING_MAP['spacing.spacing_' + num] = 'spacing' + num;
}
const FLUID_SPACING_MAP = {
  'spacing.fluid_01': 'fluidSpacing01',
  'spacing.fluid_02': 'fluidSpacing02',
  'spacing.fluid_03': 'fluidSpacing03',
  'spacing.fluid_04': 'fluidSpacing04'
};

const SIZE_MAP = {};
for (let i = 1; i <= 5; i++) {
  const num = String(i).padStart(2, '0');
  SIZE_MAP['size.container_' + num] = 'container' + num;
}
SIZE_MAP['size.size_xsmall'] = 'sizeXSmall';
SIZE_MAP['size.size_small'] = 'sizeSmall';
SIZE_MAP['size.size_medium'] = 'sizeMedium';
SIZE_MAP['size.size_large'] = 'sizeLarge';
SIZE_MAP['size.size_xlarge'] = 'sizeXLarge';
SIZE_MAP['size.size_2xlarge'] = 'size2XLarge';
SIZE_MAP['size.icon_01'] = 'iconSize01';
SIZE_MAP['size.icon_02'] = 'iconSize02';
for (let i = 1; i <= 7; i++) {
  const num = String(i).padStart(2, '0');
  SIZE_MAP['size.layout_' + num] = 'layout' + num;
}

const SHAPE_MAP = {
  'shape.radius_00': 'borderRadius00',
  'shape.radius_02': 'borderRadius02',
  'shape.radius_04': 'borderRadius04',
  'shape.radius_08': 'borderRadius08',
  'shape.radius_16': 'borderRadius16',
  'shape.radius_24': 'borderRadius24',
  'shape.radius_max': 'borderRadiusMax'
};

// Control roles (v5): the geometry Carbon states for its own controls, read
// from the same layout scale by the token Carbon's component styles name
const CONTROL_MAP = {
  'control.button_height': 'sizeLarge',
  'control.button_radius': 'borderRadius00',
  'control.button_padding_start': 'spacing05',
  'control.button_padding_end': 'spacing10',
  'control.button_icon_size': 'iconSize01',
  'control.field_height': 'sizeMedium',
  'control.field_radius': 'borderRadius00',
  'control.field_icon_size': 'iconSize01',
  'control.checkbox_size': 'spacing05',
  'control.option_height': 'sizeMedium'
};
// The checkbox border is Carbon's one-pixel control border
const CONTROL_LITERALS = {
  'control.checkbox_border': 1
};

// Role type sets (v5): the set Carbon draws each control label in
const TYPE_ROLE_MAP = {
  'type.button_label': 'bodyCompact01',
  'type.field_label_raised': 'label01'
};

// Role colors (v5): the theme token Carbon's component styles read for each role
const COLOR_ROLE_MAP = {
  'color.button_tonal': 'layerAccent01',
  'color.button_tonal_hover': 'layerAccentHover01',
  'color.button_tonal_active': 'layerSelected01',
  'color.text_on_button_tonal': 'textPrimary',
  'color.button_elevated': 'layer01',
  'color.button_elevated_hover': 'layerHover01',
  'color.button_elevated_active': 'layerHover01',
  'color.control_checked': 'iconPrimary'
};

const BREAKPOINT_MAP = {
  'breakpoint.sm': 320,
  'breakpoint.md': 672,
  'breakpoint.lg': 1056,
  'breakpoint.xlg': 1312,
  'breakpoint.max': 1584
};

// Motion maps
const DURATION_MAP = {
  'motion.duration_fast_01': 'durationFast01',
  'motion.duration_fast_02': 'durationFast02',
  'motion.duration_moderate_01': 'durationModerate01',
  'motion.duration_moderate_02': 'durationModerate02',
  'motion.duration_slow_01': 'durationSlow01',
  'motion.duration_slow_02': 'durationSlow02'
};

const EASING_VALUES = {
  'motion.easing_standard_productive': [0.2, 0, 0.38, 0.9],
  'motion.easing_standard_expressive': [0.4, 0.14, 0.3, 1],
  'motion.easing_entrance_productive': [0, 0, 0.38, 0.9],
  'motion.easing_entrance_expressive': [0, 0, 0.3, 1],
  'motion.easing_exit_productive': [0.2, 0, 1, 0.9],
  'motion.easing_exit_expressive': [0.4, 0.14, 1, 1]
};

// D9 structure knobs (identical across all schemes)
const D9_STRUCTURE = {
  'border.width_01': 1,
  'border.width_02': 2,
  'border.width_03': 3,
  'border.width_04': 4,
  'focus.width': 2,
  'focus.offset': 0,
  'feedback.press': 'highlight',
  'feedback.field': 'underline',
  'feedback.focus_trigger': 'any',
  'shadow.level_01': { shadow: true, layers: [{ x: 0, y: 2, blur: 6, spread: 0, color: '{color.shadow}' }] },
  'shadow.level_02': { shadow: true, layers: [{ x: 0, y: 4, blur: 8, spread: 0, color: '{color.shadow}' }] },
  'shadow.level_03': { shadow: true, layers: [{ x: 0, y: 8, blur: 16, spread: 0, color: '{color.shadow}' }] },
  'stacking.dropdown': 9100,
  'stacking.modal': 9000,
  'stacking.header': 8000,
  'stacking.overlay': 6000,
  'stacking.floating': 6000,
  // v9: the skip link sits above everything while focused
  // (`header/_header.scss:444` `z-index: 9999`)
  'stacking.skip_link': 9999
};

// Section 5.5 font tokens
const FONT_TOKENS = {
  'font.family.sans': 'IBM Plex Sans',
  'font.family.serif': 'IBM Plex Serif',
  'font.family.mono': 'IBM Plex Mono',
  'font.weight.light': 300,
  'font.weight.regular': 400,
  'font.weight.semibold': 600,
  'font.weight.bold': 700
};

// --- Value conversion ----------------------------------------------------
function remToPx (value) {

  // Compute the pixel value
  const num = parseFloat(value);
  const px = num * 16;
  const rounded = Math.round(px * 100) / 100;
  // Return the rounded value
  return rounded % 1 === 0 ? Math.round(rounded) : rounded;
}

function stripPx (value) {

  // Pass a number through
  if (Number.isFinite(value)) {
    return value;
  }
  // Return the numeric part
  return parseFloat(value);
}

function stripMs (value) {

  // Pass a finite number through
  if (Number.isFinite(value)) {
    return value;
  }
  // Return the integer part
  return parseInt(value, 10);
}

function parseVw (value) {

  // Wrap a numeric vw
  if (Number.isFinite(value)) {
    return { viewport: true, vw: value };
  }

  // Parse the vw literal
  const match = value.match(/^([\d.]+)vw$/);

  // Use the parsed width
  if (match) {
    return { viewport: true, vw: parseFloat(match[1]) };
  }
  // Fall back to zero
  return { viewport: true, vw: 0 };
}

// --- Type set conversion -------------------------------------------------
// The line box is the upstream product itself, never its integer round:
// Chromium lays text out at the fractional box (heading01 14 x 1.42857 =
// 19.99998 draws a 19.984375 box and seats the glyph one pixel higher than
// a rounded 20), so the emitted value must preserve the product
function convertTypeSet (carbonName, carbonDef) {

  // Compute the type metrics
  const fontSize = remToPx(carbonDef.fontSize);
  const lineHeightPx = fontSize * carbonDef.lineHeight;
  let letterSpacing = 0;

  // Read the letter spacing
  if (carbonDef.letterSpacing !== undefined && carbonDef.letterSpacing !== 0) {
    letterSpacing = stripPx(carbonDef.letterSpacing);
  }

  // Default the family to sans
  let fontFamily = 'sans';

  // Use mono for code sets
  if (carbonName === 'code01' || carbonName === 'code02') {
    fontFamily = 'mono';
  } else if (carbonDef.fontFamily && carbonDef.fontFamily.includes('Serif')) {
    // Use serif when declared
    fontFamily = 'serif';
  }

  // Read the weight
  const weight = carbonDef.fontWeight !== undefined ? carbonDef.fontWeight : 400;
  // Return the type set
  return {
    type_set: true,
    font_size: fontSize,
    line_height_px: lineHeightPx,
    letter_spacing: letterSpacing,
    weight: weight,
    font_family: fontFamily
  };
}

// --- Build tokens for one scheme -----------------------------------------
function buildTokens (schemeName) {

  // Build the token map
  const tokens = {};
  const carbonScheme = CARBON_SCHEMES[schemeName];

  // Color tokens from Carbon themes
  for (const [sKey, carbonKey] of Object.entries(COLOR_MAP)) {
    // Read the scheme value
    let value = carbonScheme[carbonKey];

    // Look up a component token
    if (value === undefined) {
      // Component tokens (tag, button, notification) are per-scheme objects
      const componentToken = COMPONENT_TOKENS[carbonKey];

      // Prefer the scheme's component value and fall back to white
      if (componentToken && componentToken.whiteTheme !== undefined) {
        value = componentToken[schemeName] || componentToken.whiteTheme;
      }
    }

    // Emit the resolved value
    if (value !== undefined) {
      tokens[sKey] = value;
    }
  }

  // Spacing tokens from @carbon/layout
  for (const [sKey, carbonKey] of Object.entries(SPACING_MAP)) {
    tokens[sKey] = remToPx(carbonLayout[carbonKey]);
  }

  // Fluid spacing (viewport type)
  for (const [sKey, carbonKey] of Object.entries(FLUID_SPACING_MAP)) {
    tokens[sKey] = parseVw(carbonLayout[carbonKey]);
  }

  // Size tokens from @carbon/layout
  for (const [sKey, carbonKey] of Object.entries(SIZE_MAP)) {
    const val = carbonLayout[carbonKey];

    // Emit the size
    if (val !== undefined) {
      tokens[sKey] = remToPx(val);
    }
  }

  // Shape tokens from @carbon/layout
  for (const [sKey, carbonKey] of Object.entries(SHAPE_MAP)) {
    const val = carbonLayout[carbonKey];

    // Emit the radius
    if (val !== undefined) {

      // Emit the max radius
      if (carbonKey === 'borderRadiusMax') {
        tokens[sKey] = 9999;
      } else {
        tokens[sKey] = remToPx(val);
      }
    }
  }

  // Control roles (v5) from @carbon/layout, plus the one literal
  for (const [sKey, carbonKey] of Object.entries(CONTROL_MAP)) {
    tokens[sKey] = remToPx(carbonLayout[carbonKey]);
  }

  // Emit the control literals
  for (const [sKey, value] of Object.entries(CONTROL_LITERALS)) {
    tokens[sKey] = value;
  }

  // Role colors (v5) from the scheme
  for (const [sKey, carbonKey] of Object.entries(COLOR_ROLE_MAP)) {
    tokens[sKey] = carbonScheme[carbonKey];
  }

  // Breakpoint tokens
  for (const [sKey, value] of Object.entries(BREAKPOINT_MAP)) {
    tokens[sKey] = value;
  }

  // Type tokens from @carbon/type
  const TYPE_NAMES = [
    'body01', 'body02', 'bodyCompact01', 'bodyCompact02',
    'bodyLong01', 'bodyLong02', 'bodyShort01', 'bodyShort02',
    'caption01', 'caption02', 'code01', 'code02',
    'display01', 'display02', 'display03', 'display04',
    'expressiveHeading01', 'expressiveHeading02', 'expressiveHeading03',
    'expressiveHeading04', 'expressiveHeading05', 'expressiveHeading06',
    'expressiveParagraph01',
    'fluidDisplay01', 'fluidDisplay02', 'fluidDisplay03', 'fluidDisplay04',
    'fluidHeading03', 'fluidHeading04', 'fluidHeading05', 'fluidHeading06',
    'fluidParagraph01', 'fluidQuotation01', 'fluidQuotation02',
    'heading01', 'heading02', 'heading03', 'heading04', 'heading05', 'heading06', 'heading07',
    'headingCompact01', 'headingCompact02',
    'helperText01', 'helperText02',
    'label01', 'label02',
    'legal01', 'legal02',
    'productiveHeading01', 'productiveHeading02', 'productiveHeading03',
    'productiveHeading04', 'productiveHeading05', 'productiveHeading06', 'productiveHeading07',
    'quotation01', 'quotation02'
  ];

  // Emit each type set
  for (const typeName of TYPE_NAMES) {
    const carbonDef = cType[typeName];

    // Emit the type set when defined
    if (carbonDef && carbonDef.fontSize !== undefined) {
      tokens['type.' + typeSuperloomName(typeName)] = convertTypeSet(typeName, carbonDef);
    }
  }

  // Role type sets (v5)
  for (const [sKey, typeName] of Object.entries(TYPE_ROLE_MAP)) {
    tokens[sKey] = convertTypeSet(typeName, cType[typeName]);
  }

  // Motion durations from @carbon/motion
  for (const [sKey, carbonKey] of Object.entries(DURATION_MAP)) {
    tokens[sKey] = stripMs(carbonMotion[carbonKey]);
  }

  // Motion easings (verified against Section 5.6)
  for (const [sKey, expected] of Object.entries(EASING_VALUES)) {
    tokens[sKey] = expected;
  }

  // D9 structure knobs
  for (const [sKey, value] of Object.entries(D9_STRUCTURE)) {
    tokens[sKey] = value;
  }

  // Font tokens (Section 5.5)
  for (const [sKey, value] of Object.entries(FONT_TOKENS)) {
    tokens[sKey] = value;
  }

  // Anatomy enums (v4)
  for (const [sKey, value] of Object.entries(ANATOMY)) {
    tokens[sKey] = value;
  }

  // Icon literals (v4)
  for (const [sKey, value] of Object.entries(ICONS)) {
    tokens[sKey] = value;
  }

  // Role grid (v5 amendment): Carbon's answer to every cell, never the default's
  for (const [sKey, value] of Object.entries(GRID_RECIPE)) {
    tokens[sKey] = value;
  }

  // v9: the low-contrast content switcher fills are per-scheme component
  // tokens, not semantic roles - the recipe stands in `layer_02` colours and
  // the scheme's own fills replace them here
  // (`@carbon/themes/js/generated/component-tokens/content-switcher.js`)
  tokens['color.content_switcher_low_contrast_container'] =
    carbonContentSwitcher.contentSwitcherBackground[schemeName] || carbonContentSwitcher.contentSwitcherBackground.whiteTheme;
  tokens['color.content_switcher_low_contrast_container_hover'] =
    carbonContentSwitcher.contentSwitcherBackgroundHover[schemeName] || carbonContentSwitcher.contentSwitcherBackgroundHover.whiteTheme;
  tokens['color.content_switcher_low_contrast_container_selected'] =
    carbonContentSwitcher.contentSwitcherSelected[schemeName] || carbonContentSwitcher.contentSwitcherSelected.whiteTheme;

  // Return the token map
  return tokens;
}

// --- Complete from default template -------------------------------------
function completeFromDefault (tokens) {

  // Collect the names filled from the default
  const fromDefault = [];
  const defaultLight = defaultProfile.schemes.light;

  // Fill each missing key
  for (const key of contractKeys) {

    // Take the default's value
    if (!(key in tokens)) {
      tokens[key] = defaultLight.tokens[key];
      fromDefault.push(key);
    }
  }

  // Sort the filled names
  fromDefault.sort();
  // Return the filled names
  return fromDefault;
}

// --- Serialize with single quotes ----------------------------------------
function serialize (obj, indent) {

  // Return a single-quoted literal for the generated JavaScript
  return JSON.stringify(obj, null, indent).replace(/"/g, '\'');
}

// --- Build and write schemes ---------------------------------------------
function buildScheme (schemeName) {

  // Build the scheme pieces
  const polarity = SCHEME_POLARITY[schemeName];
  const tokens = buildTokens(schemeName);
  const fromDefault = completeFromDefault(tokens);

  // Return the scheme object
  return {
    polarity: polarity,
    scales: { base_font_size: 16 },
    tokens: tokens,
    meta: meta,
    variants: VARIANTS,
    from_default: fromDefault,
    provenance: PROVENANCE
  };
}

function writeScheme (schemeName, fileName) {

  // Build and write the scheme
  const scheme = buildScheme(schemeName);
  const content = '// Info: Auto-generated by scripts/generate.js. Do not edit by hand.\n' +
    '// Carbon ' + schemeName + ' scheme - from @carbon/themes@' + THEMES_VERSION + '.\n' +
    'export default Object.freeze(' + serialize(scheme, 2) + ');\n';
  writeFileSync(resolve(outDir, fileName), content);
}

// --- Assertions -----------------------------------------------------------
const SCHEME_NAMES = ['white', 'g10', 'g90', 'g100'];

for (const schemeName of SCHEME_NAMES) {
  // Build the scheme and count its tokens
  const scheme = buildScheme(schemeName);
  const keyCount = Object.keys(scheme.tokens).length;

  // Refuse a wrong token count
  if (keyCount !== contractKeys.length) {
    throw new Error(schemeName + ' has ' + keyCount + ' tokens, expected ' + contractKeys.length);
  }

  // Verify easings
  for (const [easingKey, expected] of Object.entries(EASING_VALUES)) {
    const actual = scheme.tokens[easingKey];

    // Refuse a mismatched easing
    if (!Array.isArray(actual) || actual.length !== 4 ||
        actual[0] !== expected[0] || actual[1] !== expected[1] ||
        actual[2] !== expected[2] || actual[3] !== expected[3]) {
      throw new Error(schemeName + ' easing ' + easingKey + ' mismatch');
    }
  }

  // Verify tag count
  const tagKeys = Object.keys(scheme.tokens).filter(function (k) {
    // Return whether the key is a tag
    return /^color\.tag_(background|color|border|hover)_/.test(k);
  });

  // Refuse a wrong tag count
  if (tagKeys.length !== 40) {
    throw new Error(schemeName + ' has ' + tagKeys.length + ' tag tokens, expected 40');
  }

  // Every anatomy, icon and control token is Carbon's own, never completed from the default template
  for (const key of scheme.from_default) {

    // Require anatomy, icon and control tokens to come from Carbon
    if (key.indexOf('anatomy.') === 0 || key.indexOf('icon.') === 0 || key.indexOf('control.') === 0) {
      throw new Error(schemeName + ' completed ' + key + ' from the default template');
    }
  }

  // Report the scheme's counts
  console.log(schemeName + ': ' + keyCount + ' tokens, ' + scheme.from_default.length + ' from default template, ' + tagKeys.length + ' tags, ' + Object.keys(ICONS).length + ' icons');
}

// --- Write files ----------------------------------------------------------
mkdirSync(outDir, { recursive: true });
writeScheme('white', 'white.js');
writeScheme('g10', 'g10.js');
writeScheme('g90', 'g90.js');
writeScheme('g100', 'g100.js');

console.log('Wrote 4 scheme files to ' + outDir);
