// Info: The carbon template's answer to every cell of the contract's role
// grid, from Carbon's own component styles (pinned `@carbon/styles`): each
// cell an alias to the Carbon token that part draws in, resolved in each
// scheme. The facts behind the cells that are not today's plain tokens:
// a button's focus ring is `border-color: $focus` with `box-shadow: inset 0
// 0 0 1px $focus, inset 0 0 0 2px $background` (2px of focus color inside
// the edge, then a 1px page-color line; `button/_mixins.scss`), a tertiary
// button fills with `$button-tertiary` and inks `$text-inverse` on focus and
// clears its border while pressed, a danger tertiary fills with
// `$button-danger-primary` and inks `$text-on-color` on focus and draws its
// border in `$button-danger-active` while pressed
// (`button/_button.scss`), a ghost inks
// `$link-primary-hover` while hovered or pressed, a danger tertiary draws its
// border in `$button-danger-hover` while hovered, a disabled outlined kind
// draws its border in `$button-disabled`; a field and a select draw their
// focus outline 2px inside the frame, a checkbox 1px outside its box; a
// select fills with `$field-hover` on hover, a text input does not change;
// a disabled text input keeps its `$border-strong` underline, a disabled
// select draws no border. A cell the contract adds and this table
// does not answer stops the generator.

/* eslint-disable superloom/utils-primitives -- This standalone generator recipe has no Lib.Utils in scope. */

// Kinds whose rest container is a fill; the others draw on the page
const FILLED = Object.freeze({
  primary: { fill: 'button_primary', hover: 'button_primary_hover', active: 'button_primary_active', label: 'text_on_color' },
  secondary: { fill: 'button_secondary', hover: 'button_secondary_hover', active: 'button_secondary_active', label: 'text_on_color' },
  danger: { fill: 'button_danger_primary', hover: 'button_danger_hover', active: 'button_danger_active', label: 'text_on_color' },
  tonal: { fill: 'button_tonal', hover: 'button_tonal_hover', active: 'button_tonal_active', label: 'text_on_button_tonal' },
  elevated: { fill: 'button_elevated', hover: 'button_elevated_hover', active: 'button_elevated_active', label: 'link_primary', engaged: 'link_primary_hover' }
});

// Kinds drawn on the page: a fill only while hovered or pressed, and the
// label color while that fill shows (`engaged`)
const ON_PAGE = Object.freeze({
  tertiary: { hover: 'button_tertiary_hover', active: 'button_tertiary_active', label: 'button_tertiary', engaged: 'text_inverse', border: 'button_tertiary', focus: 'button_tertiary' },
  ghost: { hover: 'background_hover', active: 'background_active', label: 'link_primary', engaged: 'link_primary_hover', border: null, focus: null },
  danger_tertiary: { hover: 'button_danger_hover', active: 'button_danger_active', label: 'button_danger_secondary', engaged: 'text_on_color', border: 'button_danger_secondary', borderHover: 'button_danger_hover', borderActive: 'button_danger_active', focus: 'button_danger_primary' },
  danger_ghost: { hover: 'button_danger_hover', active: 'button_danger_active', label: 'button_danger_secondary', engaged: 'text_on_color', border: null, focus: null }
});

const NONE = 'rgba(0, 0, 0, 0)';


/********************************************************************
An alias to a color leaf, or the transparent color for none.

@param {String|null} leaf - Color leaf

@return {String}
*********************************************************************/
function colorOf (leaf) {

  // Return the color reference or none
  return leaf === null ? NONE : '{color.' + leaf + '}';

}


/********************************************************************
The cells of one button kind.

@param {String} kind - Kind name

@return {Object} - Token name -> entry
*********************************************************************/
function buttonCells (kind) {

  // Build the token map and the put helper
  const out = {};
  const entry = FILLED[kind] || ON_PAGE[kind];
  const put = function (part, state, value) {

    // Write the cell entry
    out['color.button_' + kind + '_' + part + (state === 'enabled' ? '' : '_' + state)] = value;
  };

  // Write the filled cells
  if (FILLED[kind]) {
    // Read the filled palette
    const k = FILLED[kind];
    put('container', 'enabled', colorOf(k.fill));
    put('container', 'hover', colorOf(k.hover));
    put('container', 'active', colorOf(k.active));
    put('container', 'focus', colorOf(k.fill));
    put('container', 'disabled', colorOf('button_disabled'));
    put('label', 'enabled', colorOf(k.label));
    put('label', 'hover', colorOf(k.engaged || k.label));
    put('label', 'active', colorOf(k.engaged || k.label));
    put('label', 'focus', colorOf(k.label));
    put('label', 'disabled', colorOf('text_on_color_disabled'));

    // Clear the border in each live state
    for (const state of ['enabled', 'hover', 'active']) {
      put('border', state, NONE);
    }

    // Write the disabled border
    put('border', 'disabled', colorOf('button_disabled'));
  } else {
    // Read the on-page palette
    const k = ON_PAGE[kind];
    put('container', 'enabled', NONE);
    put('container', 'hover', colorOf(k.hover));
    put('container', 'active', colorOf(k.active));
    put('container', 'focus', colorOf(k.focus));
    put('container', 'disabled', NONE);
    put('label', 'enabled', colorOf(k.label));
    put('label', 'hover', colorOf(k.engaged));
    put('label', 'active', colorOf(k.engaged));
    put('label', 'focus', k.focus === null ? colorOf(k.label) : colorOf(k.engaged));
    put('label', 'disabled', colorOf(k.disabledLabel || 'text_disabled'));
    put('border', 'enabled', colorOf(k.border));
    put('border', 'hover', colorOf(k.borderHover !== undefined ? k.borderHover : k.border));
    put('border', 'active', colorOf(k.borderActive !== undefined ? k.borderActive : (kind === 'tertiary' ? null : k.border)));
    put('border', 'disabled', k.border === null ? NONE : colorOf('button_disabled'));
  }

  // Write the selected and shadow cells
  put('container', 'selected', colorOf('background_selected'));
  put('label', 'selected', colorOf(entry.selectedLabel || 'text_primary'));
  const lifted = kind === 'elevated' ? '{shadow.level_01}' : '{shadow.level_00}';
  out['shadow.button_' + kind] = lifted;
  out['shadow.button_' + kind + '_hover'] = lifted;
  out['shadow.button_' + kind + '_active'] = lifted;
  out['shadow.button_' + kind + '_disabled'] = '{shadow.level_00}';

  // Return the token map
  return out;

}


/********************************************************************
Every grid cell's entry.

@param {Object} grid - `contract.grid`

@return {Object} - Token name -> entry
*********************************************************************/
export default function buildGridRecipe (grid) {

  // Build the recipe map
  const recipe = {
    // Field family: a filled frame on an underline, the label above in secondary text
    'color.field_container': colorOf('field_01'),
    'color.field_container_hover': colorOf('field_hover_01'),
    'color.field_container_disabled': colorOf('field_01'),
    'color.text_input_container_hover': colorOf('field_01'),
    'color.field_outline': colorOf('border_strong_01'),
    'color.field_outline_hover': colorOf('border_strong_01'),
    'color.field_outline_focus': colorOf('border_strong_01'),
    // A disabled text input keeps its strong border; a disabled select draws none (its member cell)
    'color.field_outline_disabled': colorOf('border_strong_01'),
    'color.field_outline_invalid': colorOf('border_strong_01'),
    'color.field_outline_invalid_hover': colorOf('border_strong_01'),
    'color.field_outline_invalid_focus': colorOf('border_strong_01'),
    'color.select_outline_disabled': NONE,
    'color.select_indicator_focus': colorOf('icon_primary'),
    'color.field_ring_invalid': colorOf('support_error'),
    'color.field_focus_ring': colorOf('focus'),
    'color.field_label': colorOf('text_secondary'),
    'color.field_label_hover': colorOf('text_secondary'),
    'color.field_label_focus': colorOf('text_secondary'),
    'color.field_label_disabled': colorOf('text_disabled'),
    'color.field_label_invalid': colorOf('text_secondary'),
    'color.field_label_invalid_hover': colorOf('text_secondary'),
    'color.field_label_invalid_focus': colorOf('text_secondary'),
    'color.field_value': colorOf('text_primary'),
    'color.field_value_disabled': colorOf('text_disabled'),
    'color.field_placeholder': colorOf('text_placeholder'),
    'color.field_placeholder_disabled': colorOf('text_disabled'),
    'color.field_helper': colorOf('text_helper'),
    'color.field_helper_disabled': colorOf('text_disabled'),
    'color.field_message_invalid': colorOf('text_error'),
    'color.field_indicator': colorOf('icon_primary'),
    'color.field_indicator_hover': colorOf('icon_primary'),
    'color.field_indicator_focus': colorOf('icon_primary'),
    'color.field_indicator_disabled': colorOf('icon_disabled'),
    'color.field_indicator_invalid': colorOf('icon_primary'),
    'color.field_indicator_invalid_hover': colorOf('icon_primary'),
    'color.field_indicator_invalid_focus': colorOf('icon_primary'),
    'color.field_invalid_icon': colorOf('support_error'),
    'color.field_invalid_icon_hover': colorOf('support_error'),
    'color.field_invalid_icon_focus': colorOf('support_error'),
    'control.field_outline_width': '{border.width_01}',
    'control.field_outline_width_focus': '{border.width_01}',
    'control.field_invalid_ring_width': '{border.width_02}',
    'control.field_focus_width': '{focus.width}',
    'control.field_focus_offset': -2,
    'control.field_padding_inline': '{spacing.spacing_05}',
    'control.field_icon_inset': '{spacing.spacing_05}',
    'control.field_icon_gap': '{spacing.spacing_03}',
    'control.field_message_inset': 0,
    'control.field_message_gap': '{spacing.spacing_02}',
    'type.field_value': '{type.body_compact_01}',
    'type.field_label': '{type.label01}',
    'type.field_helper': '{type.helper_text_01}',
    // Button family: a ring drawn inside the edge with a page-color line inside it
    'color.button_focus_ring': colorOf('focus'),
    'color.button_focus_gap': colorOf('background'),
    'control.button_focus_width': '{focus.width}',
    'control.button_focus_offset': -2,
    'control.button_focus_gap_width': '{border.width_01}',
    'control.button_ghost_padding_start': '{control.button_padding_start}',
    'control.button_ghost_padding_end': '{control.button_padding_start}',
    'control.button_min_width': 0,
    // Selection family: an icon-colored box, filled when checked, no state layer
    'color.selection_outline': colorOf('icon_primary'),
    'color.selection_outline_hover': colorOf('icon_primary'),
    'color.selection_outline_active': colorOf('icon_primary'),
    'color.selection_outline_focus': colorOf('icon_primary'),
    'color.selection_outline_disabled': colorOf('icon_disabled'),
    'color.selection_outline_invalid': colorOf('support_error'),
    'color.selection_container': colorOf('control_checked'),
    'color.selection_container_hover': colorOf('control_checked'),
    'color.selection_container_active': colorOf('control_checked'),
    'color.selection_container_focus': colorOf('control_checked'),
    'color.selection_container_disabled': colorOf('icon_disabled'),
    'color.selection_container_invalid': colorOf('control_checked'),
    'color.selection_mark': colorOf('icon_inverse'),
    'color.selection_mark_disabled': colorOf('icon_inverse'),
    'color.selection_layer_hover': NONE,
    'color.selection_layer_active': NONE,
    'color.selection_layer_selected_hover': NONE,
    'color.selection_layer_selected_active': NONE,
    'color.selection_label': colorOf('text_primary'),
    'color.selection_label_disabled': colorOf('text_disabled'),
    'color.selection_helper': colorOf('text_helper'),
    'color.selection_message_invalid': colorOf('text_error'),
    'color.selection_invalid_icon': colorOf('support_error'),
    'color.selection_focus_ring': colorOf('focus'),
    'control.selection_focus_width': '{focus.width}',
    'control.selection_focus_offset': 1,
    'control.selection_focus_radius': '{shape.radius_02}',
    'control.selection_layer_size': '{size.size_medium}',
    // v6 List family: the option list a select, dropdown or menu draws
    // (`list-box/_list-box.scss:572-680` and `menu/_menu.scss`): a layer fill
    // with the popover shadow, item labels in secondary text going primary on
    // hover and selected, hover `$layer-hover`, pressed `$layer-selected`, the
    // selected row `$layer-selected` (`--selected-hover` on hover), the item
    // divider `$border-subtle-01`
    'color.list_container': colorOf('layer_01'),
    'color.list_item_label': colorOf('text_secondary'),
    'color.list_item_label_hover': colorOf('text_primary'),
    'color.list_item_label_selected': colorOf('text_primary'),
    'color.list_item_label_disabled': colorOf('text_disabled'),
    'color.list_item_container_hover': colorOf('layer_hover_01'),
    'color.list_item_container_active': colorOf('layer_selected_01'),
    'color.list_item_container_selected': colorOf('layer_selected_01'),
    'color.list_item_container_selected_hover': colorOf('layer_selected_hover_01'),
    'color.list_item_divider': colorOf('border_subtle_00'),
    'control.list_item_height': '{control.option_height}',
    'control.list_item_padding_inline': '{spacing.spacing_05}',
    'control.list_item_divider_width': '{border.width_01}',
    'control.list_padding_block': 0,
    'control.list_radius': '{shape.radius_00}',
    'type.list_item': '{type.body_compact_01}',
    'shadow.list': '{shadow.level_01}',
    // Menu members: the menu's own 4px block padding and 32px items, and a
    // danger item that fills `$button-danger-primary` and inks `$text-on-color`
    // while hovered (`menu/_menu.scss:215-222`)
    'control.menu_padding_block': '{spacing.spacing_02}',
    'control.menu_item_height': '{size.size_small}',
    'control.menu_divider_width': '{border.width_01}',
    'control.menu_icon_size': '{size.icon_01}',
    // `menu/_menu.scss:38,58`: the menu floors at `min-inline-size: 10rem`,
    // `12rem` when any item carries an icon
    'control.menu_min_width': 160,
    'control.menu_icon_min_width': 192,
    // The icon's gap to the label is $spacing-03 (`menu/_menu.scss` item padding)
    'control.menu_item_gap': '{spacing.spacing_03}',
    // The item icon inks `currentColor` upstream, so it follows the label cells
    'color.menu_item_icon': '{color.list_item_label}',
    'color.menu_item_icon_hover': '{color.list_item_label_hover}',
    'color.menu_item_icon_disabled': '{color.list_item_label_disabled}',
    // `.cds--menu-item__shortcut` inherits the item's type and colour
    'type.menu_item_shortcut': '{type.list_item}',
    'color.menu_item_shortcut': '{color.list_item_label}',
    'color.menu_item_shortcut_hover': '{color.list_item_label_hover}',
    'color.menu_divider': colorOf('border_subtle_00'),
    'color.menu_item_danger_container_hover': colorOf('button_danger_primary'),
    'color.menu_item_danger_label': colorOf('text_secondary'),
    'color.menu_item_danger_label_hover': colorOf('text_on_color'),
    // Field member: the text area draws no hover fill and a transparent
    // disabled underline (`text-area/_text-area.scss:113-124`)
    'color.text_area_container_hover': colorOf('field_01'),
    'color.text_area_outline_disabled': NONE,
    'type.text_area_value': '{type.body01}',
    // Selection members: the radio's checked ring keeps the outline colour and
    // its ring, dot and focus offset differ from the box's
    // (`radio-button/_radio-button.scss`)
    'color.radio_outline_selected': '{color.selection_outline}',
    'color.radio_outline_selected_hover': '{color.selection_outline_hover}',
    'color.radio_outline_selected_active': '{color.selection_outline_active}',
    'color.radio_outline_selected_focus': '{color.selection_outline_focus}',
    'control.radio_size': 18,
    'control.radio_border': '{border.width_01}',
    'control.radio_dot_size': 8,
    'control.radio_focus_offset': 1.5,
    // v6 Switch family (`toggle/_toggle.scss`): a 48 x 24 track in `$toggle-off`
    // / `$support-success`, an 18 `$icon-on-color` handle, a `$support-success`
    // check in the small size's checked handle, a 2px `$focus` ring 1px out;
    // disabled draws `$button-disabled` / `$icon-on-color-disabled`
    'color.switch_outline': NONE,
    'color.switch_outline_hover': NONE,
    'color.switch_outline_focus': NONE,
    'color.switch_outline_active': NONE,
    'color.switch_outline_disabled': NONE,
    'color.switch_track': colorOf('toggle_off'),
    'color.switch_track_hover': colorOf('toggle_off'),
    'color.switch_track_focus': colorOf('toggle_off'),
    'color.switch_track_active': colorOf('toggle_off'),
    'color.switch_track_disabled': colorOf('button_disabled'),
    'color.switch_track_selected': colorOf('support_success'),
    'color.switch_track_selected_hover': colorOf('support_success'),
    'color.switch_track_selected_focus': colorOf('support_success'),
    'color.switch_track_selected_active': colorOf('support_success'),
    'color.switch_track_selected_disabled': colorOf('button_disabled'),
    'color.switch_handle': colorOf('icon_on_color'),
    'color.switch_handle_hover': colorOf('icon_on_color'),
    'color.switch_handle_focus': colorOf('icon_on_color'),
    'color.switch_handle_active': colorOf('icon_on_color'),
    'color.switch_handle_disabled': colorOf('icon_on_color_disabled'),
    'color.switch_handle_selected': colorOf('icon_on_color'),
    'color.switch_handle_selected_hover': colorOf('icon_on_color'),
    'color.switch_handle_selected_focus': colorOf('icon_on_color'),
    'color.switch_handle_selected_active': colorOf('icon_on_color'),
    'color.switch_handle_selected_disabled': colorOf('icon_on_color_disabled'),
    'color.switch_mark': colorOf('support_success'),
    'color.switch_mark_disabled': colorOf('button_disabled'),
    'color.switch_layer_hover': NONE,
    'color.switch_layer_active': NONE,
    'color.switch_layer_selected_hover': NONE,
    'color.switch_layer_selected_active': NONE,
    'color.switch_focus_ring': colorOf('focus'),
    'control.switch_track_width': 48,
    'control.switch_track_height': 24,
    'control.switch_outline_width': 0,
    'control.switch_handle_size': 18,
    'control.switch_handle_size_selected': 18,
    'control.switch_handle_size_pressed': 18,
    'control.switch_focus_width': '{focus.width}',
    'control.switch_focus_offset': 1,
    // v6 Tag family (`tag/_tag.scss`): the read-only tag is the gray hue with
    // no outline; a 24 pill at the default size, padding 8 or 4 with an icon;
    // disabled is `$layer` with `$text-disabled`
    'color.tag_container': colorOf('tag_background_gray'),
    // v7 batch 6 B3 amendment: the untyped interactive tag hovers on the
    // neutral tag's own hover
    'color.tag_container_hover': colorOf('tag_hover_gray'),
    'color.tag_container_disabled': colorOf('layer_01'),
    'color.tag_label': colorOf('tag_color_gray'),
    'color.tag_label_disabled': colorOf('text_disabled'),
    'color.tag_outline': NONE,
    'color.tag_outline_disabled': NONE,
    'color.tag_icon': colorOf('tag_color_gray'),
    'color.tag_icon_disabled': colorOf('text_disabled'),
    'control.tag_height': '{size.size_xsmall}',
    // v7 milestone 3 amendment: the small tag's height is a cell now -
    // 18, what the spec sum size.icon_01 + spacing.spacing_01 gave
    // (tag/_tag.scss:53 `min-block-size: layout.size('height')`, sm = 18)
    'control.tag_height_small': 18,
    'control.tag_radius': '{shape.radius_16}',
    'control.tag_padding_inline': '{spacing.spacing_03}',
    'control.tag_padding_icon': '{spacing.spacing_02}',
    'control.tag_outline_width': 0,
    'control.tag_icon_size': '{size.icon_01}',
    'type.tag_label': '{type.label01}',
    // v6 Progress family (`progress-bar/_progress-bar.scss`): an 8px square
    // track in `$border-subtle`, the indicator `$interactive` going
    // `$support-success` / `$support-error` when finished
    'color.progress_track': colorOf('border_subtle_00'),
    'color.progress_indicator': colorOf('interactive'),
    'color.progress_indicator_success': colorOf('support_success'),
    'color.progress_indicator_error': colorOf('support_error'),
    'control.progress_height': '{spacing.spacing_03}',
    'control.progress_radius': '{shape.radius_00}',
    // v6 Tooltip family (`tooltip/_tooltip.scss`, `popover/_popover.scss`):
    // inverse surface, 16 padding, radius 2, a 12 x 6 caret 12 from the
    // anchor, 288 wide at most; the compact member pads 2 with an 8 x 4 caret
    // 8 from the anchor
    'color.tooltip_container': colorOf('background_inverse'),
    'color.tooltip_label': colorOf('text_inverse'),
    'type.tooltip_label': '{type.body01}',
    'control.tooltip_padding_block': '{spacing.spacing_05}',
    'control.tooltip_padding_inline': '{spacing.spacing_05}',
    'control.tooltip_radius': '{shape.radius_02}',
    'control.tooltip_caret_width': 12,
    'control.tooltip_caret_height': 6,
    'control.tooltip_offset': '{spacing.spacing_04}',
    'control.tooltip_max_width': 288,
    'control.tooltip_compact_padding_block': '{spacing.spacing_01}',
    'control.tooltip_compact_caret_width': 8,
    'control.tooltip_compact_caret_height': 4,
    'control.tooltip_compact_offset': '{spacing.spacing_03}',
    'type.tooltip_compact_label': '{type.body_compact_01}',
    // v6 Tab family (`tabs/_tabs.scss`): a 40-high bar whose tabs underline in
    // `$border-subtle` (`$border-strong` on hover) and whose selected tab draws
    // a 2px `$border-interactive` full-width indicator, the contained kind on
    // `$layer-accent` with `$border-strong` separators; focus is the inset ring
    'color.tab_container': NONE,
    'color.tab_divider': NONE,
    'color.tab_track': colorOf('border_subtle_00'),
    'color.tab_track_hover': colorOf('border_strong_01'),
    'color.tab_track_disabled': colorOf('border_subtle_00'),
    'color.tab_indicator': colorOf('border_interactive'),
    'color.tab_label': colorOf('text_secondary'),
    'color.tab_label_hover': colorOf('text_primary'),
    'color.tab_label_selected': colorOf('text_primary'),
    'color.tab_label_selected_hover': colorOf('text_primary'),
    // `tabs/_tabs.scss:449`: the disabled label maps to the same color as $icon-disabled
    'color.tab_label_disabled': colorOf('icon_disabled'),
    'color.tab_layer_hover': NONE,
    'color.tab_layer_active': NONE,
    'color.tab_layer_selected_hover': NONE,
    'color.tab_layer_selected_active': NONE,
    'color.tab_focus_ring': colorOf('focus'),
    'color.tab_contained_container': colorOf('layer_accent_01'),
    'color.tab_contained_container_hover': colorOf('layer_accent_hover_01'),
    'color.tab_contained_container_selected': colorOf('layer_01'),
    'color.tab_contained_separator': colorOf('border_strong_01'),
    'control.tab_height': '{size.size_medium}',
    // The contained kind seats on the next measure up, its label two
    // `$spacing-03` blocks in from each edge (`tabs/_tabs.scss`)
    'control.tab_contained_height': '{size.size_large}',
    'control.tab_contained_padding_block': '{spacing.spacing_03}',
    'control.tab_padding_inline': '{spacing.spacing_05}',
    // Each item carries a hidden dismissable seat that reserves a hairline
    'control.tab_item_gap': '{border.width_01}',
    // That seat is 3px wide inside -1px margins and shrinks while no item
    // does, so an overflowing row closes it to the two margins
    // (`tabs/_tabs.scss` `.cds--tabs__nav-item--close--hidden`)
    'control.tab_item_gap_min': -2,
    'control.tab_divider_width': 0,
    'control.tab_track_width': '{border.width_02}',
    'control.tab_indicator_width': '{border.width_02}',
    'control.tab_indicator_radius': '{shape.radius_00}',
    'control.tab_focus_width': '{focus.width}',
    'control.tab_focus_offset': -2,
    'type.tab_label': '{type.body_compact_01}',
    'type.tab_label_selected': '{type.heading_compact_01}',
    // v6 Dialog family (`modal/_modal.scss`): `$layer` over `$overlay`, a 1px
    // `$border-subtle-01` frame, square, unshadowed, sized per size by
    // viewport percentage (0 bounds: unclamped); header 16/16, label-to-heading
    // 4, body 8/48, the 64 footer filled edge to edge
    'color.dialog_scrim': colorOf('overlay'),
    'color.dialog_container': colorOf('layer_01'),
    // _modal.scss:83 names $border-subtle-01, not the contextual $border-subtle
    'color.dialog_border': colorOf('border_subtle_01'),
    'color.dialog_heading': colorOf('text_primary'),
    'color.dialog_body': colorOf('text_primary'),
    'control.dialog_border_width': '{border.width_01}',
    'control.dialog_radius': '{shape.radius_00}',
    'control.dialog_min_width': 0,
    'control.dialog_max_width': 0,
    'control.dialog_min_height': 0,
    'control.dialog_padding_inline': '{spacing.spacing_05}',
    'control.dialog_padding_top': '{spacing.spacing_05}',
    'control.dialog_header_gap': '{spacing.spacing_02}',
    // `_modal.scss`: `.cds--modal-header` margins `0.5rem` between itself and the content
    'control.dialog_header_space': '{spacing.spacing_03}',
    'control.dialog_body_padding_top': '{spacing.spacing_03}',
    'control.dialog_body_padding_bottom': '{spacing.spacing_09}',
    'control.dialog_actions_height': '{size.size_xlarge}',
    'control.dialog_actions_gap': 0,
    'control.dialog_actions_padding': 0,
    'control.dialog_close_icon_size': '{size.icon_02}',
    'type.dialog_heading': '{type.heading03}',
    'type.dialog_body': '{type.body01}',
    'shadow.dialog': '{shadow.level_00}',
    // v6 Notification family (`notification/_toast-notification.scss`):
    // `$background-inverse` toast 288 wide, a 3px `$support-<status>-inverse`
    // marker, a 20 status icon, and its own 0.2-alpha shadow
    'color.notification_container': colorOf('background_inverse'),
    'color.notification_text': colorOf('text_inverse'),
    'color.notification_close_icon': colorOf('icon_inverse'),
    'color.notification_action': colorOf('link_inverse'),
    'color.notification_marker_error': colorOf('support_error_inverse'),
    'color.notification_marker_success': colorOf('support_success_inverse'),
    'color.notification_marker_info': colorOf('support_info_inverse'),
    'color.notification_marker_warning': colorOf('support_warning_inverse'),
    'control.notification_width': 288,
    'control.notification_radius': '{shape.radius_00}',
    'control.notification_marker_width': 3,
    'control.notification_icon_size': '{size.icon_02}',
    'type.notification_title': '{type.heading_compact_01}',
    'type.notification_body': '{type.body_compact_01}',
    'shadow.notification': { shadow: true, layers: [{ x: 0, y: 2, blur: 6, spread: 0, color: 'rgba(0, 0, 0, 0.2)' }] },
    // v6 Icon button members: the icon-only ghost inks icon-primary through
    // every phase but disabled (upstream .cds--btn--ghost.cds--btn--icon-only);
    // the outlined kind's icon follows its label (currentColor)
    'color.icon_button_ghost_icon': '{color.icon_primary}',
    'color.icon_button_ghost_icon_hover': '{color.icon_primary}',
    'color.icon_button_ghost_icon_active': '{color.icon_primary}',
    'color.icon_button_ghost_icon_focus': '{color.icon_primary}',
    'color.icon_button_ghost_icon_disabled': '{color.icon_disabled}',
    'color.icon_button_ghost_icon_selected': '{color.icon_primary}',
    'color.icon_button_tertiary_icon': '{color.button_tertiary_label}',
    'color.icon_button_tertiary_icon_hover': '{color.button_tertiary_label_hover}',
    'color.icon_button_tertiary_icon_active': '{color.button_tertiary_label_active}',
    'color.icon_button_tertiary_icon_focus': '{color.button_tertiary_label_focus}',
    'color.icon_button_tertiary_icon_disabled': '{color.button_tertiary_label_disabled}',
    'color.icon_button_tertiary_icon_selected': '{color.button_tertiary_label_selected}',
    // The icon button's selected face and ink alias the kind's selected cells
    'color.icon_button_primary_container_selected': '{color.button_primary_container_selected}',
    'color.icon_button_secondary_container_selected': '{color.button_secondary_container_selected}',
    'color.icon_button_ghost_container_selected': '{color.button_ghost_container_selected}',
    'color.icon_button_tertiary_container_selected': '{color.button_tertiary_container_selected}',
    'color.icon_button_primary_icon_selected': '{color.button_primary_label_selected}',
    'color.icon_button_secondary_icon_selected': '{color.button_secondary_label_selected}',
    // The toggle's unselected face is the kind's rest: container and ink
    // alias the rest cells the kind paints with
    'color.icon_button_primary_container_unselected': '{color.button_primary_container}',
    'color.icon_button_secondary_container_unselected': '{color.button_secondary_container}',
    'color.icon_button_ghost_container_unselected': '{color.button_ghost_container}',
    'color.icon_button_tertiary_container_unselected': '{color.button_tertiary_container}',
    'color.icon_button_primary_icon_unselected': '{color.button_primary_label}',
    'color.icon_button_secondary_icon_unselected': '{color.button_secondary_label}',
    'color.icon_button_ghost_icon_unselected': '{color.icon_button_ghost_icon}',
    'color.icon_button_tertiary_icon_unselected': '{color.icon_button_tertiary_icon}',
    'control.icon_button_size': '{control.button_height}',
    'control.icon_button_icon_size': '{size.icon_01}',
    // v7 Button set members: $button-separator hairlines between adjacent
    // items, drawn in the icon-disabled and layer-disabled roles on disabled
    'color.button_set_separator': colorOf('button_separator'),
    'color.button_set_separator_disabled': colorOf('icon_on_color_disabled'),
    'color.button_set_separator_stacked_disabled': colorOf('layer_selected_disabled'),
    'control.button_set_item_max_width': 196,
    'control.button_set_gap': 0,
    'control.button_set_fluid_min_width': 176,
    'control.button_set_fluid_max_width': 232,
    'control.button_set_fluid_ghost_padding_start': '{spacing.spacing_07}',
    // v7 Button skeleton member
    'control.button_skeleton_width': 150,
    // v7 Combo button members
    'control.combo_button_min_width': 160,
    'control.combo_button_max_width': 240,
    // v7 Divider family: a subtle line, indented from the edge
    'color.divider': colorOf('border_subtle_00'),
    'control.divider_width': '{border.width_01}',
    'control.divider_inset': '{spacing.spacing_05}',
    // v7 Link family: Carbon's link colours, focus ring and type sets
    'color.link_label': colorOf('link_primary'),
    'color.link_label_hover': colorOf('link_primary_hover'),
    'color.link_label_active': colorOf('link_primary'),
    'color.link_label_visited': colorOf('link_visited'),
    'color.link_label_disabled': colorOf('text_disabled'),
    'color.link_focus_ring': colorOf('focus'),
    'control.link_focus_width': 1,
    'control.link_icon_gap': '{spacing.spacing_03}',
    'control.link_icon_size': 16,
    'control.link_icon_size_large': 20,
    'type.link_label': '{type.body_compact_01}',
    'type.link_label_small': '{type.helper_text_01}',
    'type.link_label_large': '{type.body_compact_02}',
    // v7 Loading family: an interactive arc on an accent track over a scrim;
    // the stroke widths are the rendered sizes of the 10- and 16-unit svg
    // strokes in the 100-unit viewBox (88px and 16px renderings)
    'color.loading_indicator': colorOf('interactive'),
    'color.loading_track': colorOf('layer_accent_01'),
    'color.loading_scrim': colorOf('overlay'),
    'control.loading_size': 88,
    'control.loading_size_small': 16,
    'control.loading_stroke_width': 8.8,
    'control.loading_stroke_width_small': 2.56,
    'control.loading_arc': 0.81,
    'control.loading_arc_small': 0.48,
    'motion.loading_rotation': 690,
    'motion.loading_arc_cycle': 690,
    // v7 batch 6 B3 round 3 amendment: unread under the `spin` anatomy -
    // the arc's expand and rotate steps run on the standard productive curve
    'motion.loading_arc_easing': '{motion.easing_standard_productive}',
    // v7 Inline loading member: the label beside the spinner
    'type.inline_loading_label': '{type.label02}',
    'color.inline_loading_label': colorOf('text_secondary'),
    'control.inline_loading_gap': '{spacing.spacing_03}',
    'color.inline_loading_success': colorOf('support_success'),
    'color.inline_loading_error': colorOf('support_error'),
    // v7 Saving member: the fail icon in $button-danger-primary
    'type.saving_label': '{type.body_compact_01}',
    'color.saving_error_icon': colorOf('button_danger_primary'),
    'control.saving_icon_gap': '{spacing.spacing_05}',
    // v7 Progress step family: interactive steps on a subtle line
    'color.progress_step_icon': colorOf('interactive'),
    'color.progress_step_icon_incomplete': colorOf('icon_primary'),
    'color.progress_step_icon_disabled': colorOf('icon_disabled'),
    'color.progress_step_icon_invalid': colorOf('support_error'),
    // v7 batch 6 B3 amendment: the measured line is the base layer's
    // border-subtle, as menu_divider and progress_track already answer
    'color.progress_step_line': colorOf('border_subtle_00'),
    'color.progress_step_line_complete': colorOf('interactive'),
    'color.progress_step_label': colorOf('text_primary'),
    'color.progress_step_label_hover': colorOf('link_primary_hover'),
    'color.progress_step_label_focus': colorOf('focus'),
    'color.progress_step_label_disabled': colorOf('text_disabled'),
    'color.progress_step_secondary_label': colorOf('text_secondary'),
    'control.progress_step_width': 128,
    'control.progress_step_min_width': 112,
    'control.progress_step_vertical_min_height': 58,
    'control.progress_step_icon_gap': '{spacing.spacing_03}',
    'control.progress_step_icon_top': 10,
    'control.progress_step_line_width': 2,
    'control.progress_step_label_max_width': 88,
    'control.progress_step_label_max_width_vertical': 160,
    'control.progress_step_label_gap': '{spacing.spacing_03}',
    'control.progress_step_skeleton_label_width': 40,
    'control.progress_step_skeleton_label_height': 14,
    // v7 batch 6 amendment: the pressable label's 1px focus outline with
    // no offset; the vertical anatomy's 1px icon inset and 1px line; the
    // secondary label's absolute offsets
    'control.progress_step_focus_width': 1,
    'control.progress_step_vertical_icon_top': 1,
    'control.progress_step_vertical_line_width': 1,
    'control.progress_step_secondary_label_top': 28,
    'control.progress_step_secondary_label_start': 24,
    'type.progress_step_label': '{type.body_compact_01}',
    'type.progress_step_secondary_label': '{type.label01}',
    // v7 Skeleton family: $skeleton-element over $skeleton-background
    'color.skeleton_container': colorOf('skeleton_background'),
    'color.skeleton_shimmer': colorOf('skeleton_element'),
    'control.skeleton_radius': 0,
    'control.skeleton_placeholder_size': 100,
    'control.skeleton_text_height': 16,
    'control.skeleton_text_gap': '{spacing.spacing_03}',
    'control.skeleton_heading_height': 24,
    'motion.skeleton_cycle': 3000,
    // v7 Tag members: the skeleton's width, the filter tag's circular close,
    // the interactive tags' outline and ring, the selectable tag's inverse face
    'control.tag_skeleton_width': 60,
    'control.tag_close_gap': '{spacing.spacing_01}',
    'control.tag_close_icon_size': 16,
    'control.tag_close_inset': 0,
    'control.tag_close_focus_offset': 0,
    'color.tag_close_container_hover': colorOf('tag_hover_gray'),
    'color.tag_close_focus_ring': colorOf('focus'),
    // v8 review amendment: the primary draws no pressed layer on the close
    'color.tag_close_layer_active': NONE,
    // v7 batch 6 B3 round 2 amendment: the untyped dismissible tag's label
    // reads the neutral tag label
    'color.tag_dismissible_label': colorOf('tag_label'),
    'control.tag_interactive_outline_width': 1,
    // v7 batch 6 B3 amendment: the small interactive tag's measured 20px
    // (18 min-height beaten by the 16 label line plus the border and the
    // button's own block padding)
    'control.tag_interactive_height_small': 20,
    'color.tag_interactive_layer_active': NONE,
    'color.tag_interactive_outline_disabled': colorOf('border_disabled'),
    // v7 batch 6 B3 round 2 amendment: the untyped interactive tag's outline
    // (`1px solid $tag-border-gray`, `tag/_tag.scss:146`)
    'color.tag_interactive_outline': colorOf('tag_border_gray'),
    'color.tag_focus_ring': colorOf('focus'),
    'control.tag_focus_width': 2,
    'control.tag_focus_offset': 1,
    'color.tag_selectable_container': colorOf('layer_01'),
    'color.tag_selectable_container_hover': colorOf('layer_hover_01'),
    'color.tag_selectable_container_selected': colorOf('layer_selected_inverse'),
    'color.tag_selectable_container_selected_hover': colorOf('layer_selected_inverse'),
    'color.tag_selectable_label': colorOf('text_primary'),
    'color.tag_selectable_label_selected': colorOf('text_inverse'),
    // v7 batch 6 B3 round 2 amendment: selected and disabled reads the cells
    // the component answers today - color.tag_container_disabled and
    // color.tag_label_disabled
    'color.tag_selectable_container_selected_disabled': colorOf('tag_container_disabled'),
    'color.tag_selectable_label_selected_disabled': colorOf('tag_label_disabled'),
    'color.tag_selectable_outline': colorOf('border_inverse'),
    // v7 batch 6 amendment: the selectable tag draws no pressed layer -
    // the selection fill already darkens on press
    'color.tag_selectable_layer_active': NONE,
    // v8 review amendment: the unselected press reads the same cell (still
    // no pressed layer on the primary)
    'color.tag_selectable_layer_unselected_active': '{color.tag_selectable_layer_active}',
    'control.tag_selectable_outline_width_selected': 1,
    // v8 Field actions (census PasswordInput): a square seat of the field's
    // height flush with the frame's end, the text reserving the square
    // (_text-input.scss `block-size:100%; aspect-ratio:1`); inset/size/gap
    // go unread under the square anatomy, the state fills carry
    'control.field_action_inset': 0,
    'control.field_action_size': 40,
    'control.field_action_gap': 16,
    'color.field_leading_icon': colorOf('icon_secondary'),
    // search close $field-hover / $background-selected (search/_search.scss:198-211)
    'color.field_action_container_hover': colorOf('field_hover_01'),
    'color.field_action_container_active': colorOf('background_selected'),
    // census PasswordInput: the password toggle draws no hover fill
    // (`background: none`, no hover rule) - transparent
    'color.password_toggle_container_hover': NONE,
    'color.password_toggle_container_active': NONE,
    // v8 Field skeleton (census TextInputSkeleton): the label block 75 x 14
    // (form/_form.scss:100-106)
    'control.field_skeleton_label_width': 75,
    'control.field_skeleton_label_height': 14,
    // v8 metrics amendment (census TextAreaSkeleton): the block is fixed
    // at 100; there are no rows or size variants (text-area/_text-area.scss:229-238)
    'control.text_area_skeleton_height': 100,
    // v8 Time picker (census TimePicker): code-02 digits, 78 wide,
    // 98.8 (6.175rem) while invalid (time-picker/_time-picker.scss:62-81)
    'type.time_picker_value': '{type.code02}',
    'control.time_picker_input_width': 78,
    'control.time_picker_input_width_invalid': 98.8,
    'control.time_picker_select_gap': '{spacing.spacing_01}',
    // v8 Number input (census NumberInput): 1px $border-subtle dividers
    // 16 tall between the steppers (number-input/_number-input.scss)
    'color.number_input_divider': colorOf('border_subtle_00'),
    'control.number_input_divider_height': 16,
    // v8 rework amendment (census NumberInput): min-inline-size 9.375rem
    // on the field (number-input/_number-input.scss:47-72)
    'control.number_input_min_width': 150,
    // v8 review amendment (census NumberInput): the held stepper keeps the
    // hover fill; there is no independent active paint
    // (number-input/_number-input.scss:180-234)
    'color.number_input_action_container_active': '{color.field_action_container_hover}',
    // v8 Search (census Search): the disabled close and magnifier draw
    // $icon-on-color-disabled
    'color.search_icon_disabled': colorOf('icon_on_color_disabled'),
    // v8 metrics amendment (census Search): the disabled placeholder
    // hides in the field fill (search/_search.scss:116-125)
    'color.search_placeholder_disabled': '{color.field_container_disabled}',
    // v8 review amendment (census Search): a disabled search draws no
    // underline, unlike the ordinary field's border-strong disabled outline
    'color.search_outline_disabled': NONE,
    // v8 Selection groups (census CheckboxGroup, RadioButtonGroup):
    // members stacked 6 apart; the radio row spaces members $spacing-05
    'control.checkbox_group_gap': 6,
    'control.radio_group_gap_horizontal': '{spacing.spacing_05}',
    'control.radio_group_gap_vertical': 6,
    // v8 Selection skeletons (census CheckboxSkeleton, ToggleSkeleton):
    // the skeleton's own 18 circle, unlike a live switch handle
    // (toggle/_toggle.scss:226-231)
    'control.selection_skeleton_label_width': 100,
    // v8 review amendment (census RadioButtonSkeleton): the skeleton's
    // fixed 18-high label bar, not the live radio's size
    'control.radio_skeleton_label_height': 18,
    'control.toggle_skeleton_circle_size': 18,
    'control.toggle_skeleton_bar_width': 24,
    'control.toggle_skeleton_bar_height': 8,
    // v8 Slider family (census Slider, slider/_slider.scss): a square 2px
    // $border-subtle track filled $layer-selected-inverse (border-interactive
    // while the handle has focus), a 14px handle growing to 20 while held,
    // focus fill $interactive inside a 3px $layer ring, no state layer
    'control.slider_gap': '{spacing.spacing_05}',
    'control.slider_padding_block': 16,
    'control.slider_min_width': 200,
    'control.slider_max_width': 640,
    'type.slider_range_label': '{type.body_compact_01}',
    'color.slider_range_label': colorOf('text_primary'),
    'control.slider_track_height': 2,
    'control.slider_track_radius': '{shape.radius_00}',
    'color.slider_track': colorOf('border_subtle_00'),
    'color.slider_track_filled': colorOf('layer_selected_inverse'),
    'color.slider_track_filled_focus': colorOf('border_interactive'),
    'control.slider_tick_height': 4,
    'control.slider_handle_size': 14,
    // Pinned CSS: slider__thumb:hover/:focus/:active all scale(1.4286)
    // from the 14px base, so the drawn active size is 14 * 1.4286 = 20.0004
    'control.slider_handle_size_active': 20.0004,
    'color.slider_handle': colorOf('layer_selected_inverse'),
    'color.slider_handle_focus': colorOf('interactive'),
    'color.slider_handle_gap_focus': colorOf('layer_01'),
    'control.slider_state_layer_size': 0,
    'color.slider_state_layer_hover': NONE,
    'color.slider_state_layer_focus': NONE,
    'color.slider_state_layer_active': NONE,
    'shadow.slider_handle': '{shadow.level_00}',
    'color.slider_disabled': colorOf('border_disabled'),
    'color.slider_track_disabled': colorOf('border_disabled'),
    'control.slider_input_width': 64,
    'control.slider_input_width_invalid': 96,
    // v8 SliderSkeleton (census SliderSkeleton): the range label blocks 20 x 12
    'control.slider_skeleton_range_width': 20,
    'control.slider_skeleton_range_height': 12,
    // v8 metrics amendment (slider/_slider.scss): the host is 32 high -
    // the absolute track inside 16+16 padding - the track and handle run
    // edge to edge, the focused thumb grows to 20 and draws its ring
    // inside, and a disabled number field keeps no outline
    'control.slider_height': 32,
    'control.slider_track_inset': 0,
    'control.slider_handle_inset': 0,
    'control.slider_focus_size': 20,
    'control.slider_focus_offset': 0,
    'control.slider_focus_width': 2,
    'control.slider_focus_gap_width': 1,
    'control.slider_input_outline_width_disabled': '{control.field_outline_width}',
    'color.slider_focus_ring': '{color.slider_handle_focus}',
    'shadow.slider_handle_disabled': '{shadow.level_00}',
    // v8 Select members (census MultiSelect, SelectItemGroup): the option
    // checkbox seats 28 in; the optgroup label is label-01 in $text-secondary
    'control.multi_select_checkbox_inset': 28,
    'type.select_group_label': '{type.label01}',
    'color.select_group_label': colorOf('text_secondary'),
    // v8 Popover family (census Popover, popover/_popover.scss): $layer
    // surface, $text-primary, 1px $border-subtle, radius 2, a 12 x 6 caret,
    // offset 8, and the drop-shadow the open layer draws
    'color.popover_container': colorOf('layer_01'),
    'color.popover_label': colorOf('text_primary'),
    'color.popover_border': colorOf('border_subtle_00'),
    'control.popover_radius': '{shape.radius_02}',
    'control.popover_caret_width': 12,
    'control.popover_caret_height': 6,
    'control.popover_offset': '{spacing.spacing_03}',
    'shadow.popover': { shadow: true, layers: [{ x: 0, y: 2, blur: 2, spread: 0, color: 'rgba(0, 0, 0, 0.2)' }] },
    // v8 DefinitionTooltip (census DefinitionTooltip, tooltip/_tooltip.scss):
    // a dotted $border-strong term underline going $border-interactive while
    // engaged; the inverse bubble caps at 176 with 8/16 padding
    'color.definition_term_underline': colorOf('border_strong_01'),
    'color.definition_term_underline_hover': colorOf('border_interactive'),
    'control.definition_tooltip_max_width': 176,
    'control.definition_tooltip_padding_block': '{spacing.spacing_03}',
    'control.definition_tooltip_padding_inline': '{spacing.spacing_05}',
    // v8 Toggletip (census Toggletip, toggletip/_toggletip.scss): a
    // $icon-secondary trigger going $icon-primary hovered or open, offset
    // 13; the inverse content caps at 18rem and links/focus draw inverse
    'color.toggletip_icon': colorOf('icon_secondary'),
    'color.toggletip_icon_active': colorOf('icon_primary'),
    'control.toggletip_offset': 13,
    'control.toggletip_max_width': 288,
    'color.link_label_inverse': colorOf('link_inverse'),
    'color.link_label_inverse_hover': colorOf('link_inverse_hover'),
    'color.focus_ring_inverse': colorOf('focus_inverse'),
    // v8 FAB family (census FloatingActionButton, carbon S): layer_01 /
    // icon_primary for surface, the primary and secondary button faces, the
    // accent layer for tertiary; each state's fill is its face's own
    // hover/active
    'color.fab_surface_container': colorOf('layer_01'),
    'color.fab_surface_icon': colorOf('icon_primary'),
    'color.fab_primary_container': colorOf('button_primary'),
    'color.fab_primary_icon': colorOf('icon_on_color'),
    'color.fab_secondary_container': colorOf('button_secondary'),
    'color.fab_secondary_icon': colorOf('icon_on_color'),
    'color.fab_tertiary_container': colorOf('layer_accent_01'),
    'color.fab_tertiary_icon': colorOf('icon_primary'),
    'color.fab_surface_layer_hover': colorOf('layer_hover_01'),
    'color.fab_surface_layer_active': colorOf('layer_active_01'),
    'color.fab_primary_layer_hover': colorOf('button_primary_hover'),
    'color.fab_primary_layer_active': colorOf('button_primary_active'),
    'color.fab_secondary_layer_hover': colorOf('button_secondary_hover'),
    'color.fab_secondary_layer_active': colorOf('button_secondary_active'),
    'color.fab_tertiary_layer_hover': colorOf('layer_accent_hover_01'),
    'color.fab_tertiary_layer_active': colorOf('layer_accent_active_01'),
    // 48 / 32 / 64 on the size scale, icons 20 / 32, square, the level-02 shadow
    'control.fab_size': '{size.size_large}',
    'control.fab_size_small': '{size.size_small}',
    'control.fab_size_large': '{size.size_xlarge}',
    'control.fab_icon_size': '{size.icon_02}',
    'control.fab_icon_size_large': '{size.icon_04}',
    'control.fab_radius': '{shape.radius_00}',
    'control.fab_radius_small': '{shape.radius_00}',
    'control.fab_radius_large': '{shape.radius_00}',
    'shadow.fab': '{shadow.level_02}',
    'shadow.fab_hover': '{shadow.level_02}',
    'type.fab_label': '{type.body_compact_01}',
    'control.fab_extended_padding': '{spacing.spacing_05}',
    'control.fab_label_gap': '{spacing.spacing_03}',
    // v8 TagSet (census TagSet): members $spacing-03 apart
    'control.tag_set_gap': '{spacing.spacing_03}',
    // v9 adaptive cells (`v9-adaptive-contract.md` section 2): WCAG 2.2 AA
    // 2.5.8's 24px minimum target on the web base (D26 `expanded`), the
    // text scale cap, and the selection row's compact-body label
    'control.target_min': 24,
    'control.text_scale_max': 2,
    'type.selection_label': '{type.body_compact_01}',
    // v9 Tabs members (`tabs/_tabs.scss`): the 16px icon with its 8 gap,
    // the 24px close button's ink and the dismiss paddings, the tall
    // contained list, the overflow buttons on $background ($layer-accent
    // contained) with an 8px fade, the panel's padding and contained
    // sibling, and the vertical variant's geometry
    'control.tab_icon_size': 16,
    'control.tab_icon_gap': '{spacing.spacing_03}',
    'control.tab_close_size': 24,
    'control.tab_close_icon_size': 16,
    'control.tab_dismiss_padding_end': 40,
    'control.tab_contained_dismiss_padding_end': 47,
    'color.tab_close_icon': '{color.tab_label}',
    'color.tab_close_icon_selected': colorOf('icon_primary'),
    'color.tab_close_icon_disabled': colorOf('icon_disabled'),
    'type.tab_secondary_label': '{type.label01}',
    'control.tab_contained_tall_height': 64,
    'control.tab_overflow_button_width': 40,
    'control.tab_contained_overflow_button_width': 48,
    'control.tab_overflow_fade_width': 8,
    'color.tab_overflow_button': colorOf('background'),
    'color.tab_overflow_button_hover': colorOf('background_hover'),
    'color.tab_overflow_button_active': colorOf('background_active'),
    'color.tab_contained_overflow_button': colorOf('layer_accent_01'),
    'color.tab_contained_overflow_button_hover': colorOf('layer_accent_hover_01'),
    'color.tab_contained_overflow_button_active': colorOf('layer_accent_active_01'),
    'color.tab_overflow_icon': colorOf('icon_primary'),
    'control.tab_panel_padding': '{spacing.spacing_05}',
    'color.tab_panel_contained_container': colorOf('layer_01'),
    'control.tab_vertical_height': 64,
    'control.tab_vertical_indicator_width': 3,
    'color.tab_vertical_container': colorOf('layer_01'),
    'color.tab_vertical_item': colorOf('layer_01'),
    'color.tab_vertical_item_hover': colorOf('layer_hover_01'),
    'color.tab_vertical_track': colorOf('border_subtle_00'),
    'color.tab_vertical_track_hover': colorOf('border_strong_01'),
    'color.tab_vertical_divider': colorOf('border_subtle_00'),
    'control.tab_vertical_fade_height': 64,
    'control.tab_vertical_label_lines': 2,
    'control.tab_vertical_list_ratio': 0.25,
    'control.tab_skeleton_width': 160,
    'control.tab_skeleton_bar_height': 14,
    // v9 Content switcher family (`content-switcher/_content-switcher.scss`):
    // the 4px rail under a 1px `$border-inverse` outline, compact-body
    // segments 8/16 (14 inline at lg with the 20px icon), the 16px
    // separators in $border-subtle, the inset 2px $focus + 3px $focus-inset,
    // the secondary-then-inverse label, and the low-contrast kind on the
    // content-switcher component fills (written per scheme in the
    // generator) under $border-strong
    'control.content_switcher_radius': '{shape.radius_04}',
    'control.content_switcher_outline_width': '{border.width_01}',
    'control.content_switcher_padding_block': '{spacing.spacing_03}',
    'control.content_switcher_padding_inline': '{spacing.spacing_05}',
    'control.content_switcher_padding_inline_large': 14,
    'control.content_switcher_separator_height': 16,
    'control.content_switcher_focus_width': '{focus.width}',
    'control.content_switcher_icon_size': 16,
    'control.content_switcher_icon_size_large': 20,
    'control.content_switcher_icon_gap': '{spacing.spacing_03}',
    'color.content_switcher_outline': colorOf('border_inverse'),
    'color.content_switcher_outline_disabled': colorOf('border_disabled'),
    'color.content_switcher_label': colorOf('text_secondary'),
    'color.content_switcher_label_hover': colorOf('text_primary'),
    'color.content_switcher_label_selected': colorOf('text_inverse'),
    'color.content_switcher_label_disabled': colorOf('text_disabled'),
    'color.content_switcher_container_hover': colorOf('layer_hover_01'),
    'color.content_switcher_container_selected': colorOf('layer_selected_inverse'),
    'color.content_switcher_container_selected_disabled': colorOf('button_disabled'),
    'color.content_switcher_separator': colorOf('border_subtle_00'),
    'color.content_switcher_separator_disabled': colorOf('border_disabled'),
    'color.content_switcher_focus': colorOf('focus'),
    'color.content_switcher_focus_inset': colorOf('focus_inset'),
    'color.content_switcher_icon': colorOf('icon_secondary'),
    'color.content_switcher_icon_hover': colorOf('icon_primary'),
    'color.content_switcher_icon_only': colorOf('icon_primary'),
    'color.content_switcher_icon_selected': colorOf('icon_inverse'),
    'color.content_switcher_icon_disabled': colorOf('icon_disabled'),
    // Recipe stand-ins; the generator writes the per-scheme component fills
    'color.content_switcher_low_contrast_container': colorOf('layer_02'),
    // Pressed is :hover + :focus upstream: ::after paints the hover over the hover fill (_content-switcher.scss:497-560)
    'color.content_switcher_low_contrast_container_hover': colorOf('layer_hover_02'),
    'color.content_switcher_low_contrast_container_selected': colorOf('layer_selected_inverse'),
    'color.content_switcher_low_contrast_outline': colorOf('border_strong_01'),
    'color.content_switcher_low_contrast_label_selected': colorOf('text_primary'),
    'color.content_switcher_low_contrast_icon': colorOf('icon_secondary'),
    'color.content_switcher_low_contrast_icon_selected': colorOf('icon_primary'),
    'type.content_switcher_label': '{type.body_compact_01}',
    'type.content_switcher_label_selected_low_contrast': '{type.heading_compact_01}',
    // v9 Menu members (`menu/_menu.scss`, `Menu.js`, `MenuItem.js`,
    // `overflow-menu/_overflow-menu.scss`, `menu-button/_menu-button.scss`):
    // the 18rem ceiling, the 8px viewport margin and submenu offsets, the
    // border variant's $border-subtle outline and the explicit $background,
    // the danger item's 3px inner page ring, the selected item reading the
    // shared list cells, the divider's 4px block margin, the MenuButton's
    // 12rem minimum, the OverflowMenu's trigger, 3px/6px connectors and
    // 180px option clamp
    'control.menu_max_width': 288,
    'control.menu_viewport_margin': '{spacing.spacing_03}',
    // Rendered: floating-ui offset(-6/+10 main, -6 cross) plus the submenu Menu's 8 px fitValue floor (MenuItem.js:46-51, Menu.js:113-148); measured panel at item right +2, top +2
    'control.menu_submenu_offset_end': 2,
    'control.menu_submenu_offset_start': 2,
    'control.menu_submenu_offset_block': 2,
    'color.menu_border': colorOf('border_subtle_00'),
    'color.menu_container_background': colorOf('background'),
    'control.menu_item_danger_focus_inset_width': 3,
    'color.menu_item_danger_focus_inset': colorOf('background'),
    // Upstream paints no fill on a checked menu item (radio or selectable); the mark is the selection
    'color.menu_item_container_selected': NONE,
    'color.menu_item_label_selected': '{color.list_item_label}',
    'control.menu_divider_margin_block': '{spacing.spacing_02}',
    'control.menu_button_min_width': 192,
    'color.overflow_menu_trigger_hover': colorOf('background_hover'),
    'color.overflow_menu_trigger_open': colorOf('layer_01'),
    'color.overflow_menu_icon': colorOf('icon_primary'),
    'control.overflow_menu_width': 160,
    'control.overflow_menu_connector_size': 3,
    'control.overflow_menu_connector_size_side': 6,
    'control.overflow_menu_option_max_width': 180,
    // v9 Modal members (`modal/_modal.scss`): the lg column of the
    // size-and-breakpoint ratio ladder, the 24px enter offset, the scroll
    // fade's 80 -> 48 window suppressed under 300, the last child's 24, the
    // prose's 20% end gutter, and the footer's halves/quarters with the
    // 14/32 button padding
    'control.dialog_width_ratio': 0.6,
    'control.dialog_width_ratio_xs': 0.32,
    'control.dialog_width_ratio_sm': 0.42,
    'control.dialog_width_ratio_lg': 0.84,
    'control.dialog_height_ratio': 0.84,
    'control.dialog_height_ratio_xs': 0.48,
    'control.dialog_height_ratio_sm': 0.72,
    'control.dialog_height_ratio_lg': 0.96,
    'control.dialog_enter_offset': 24,
    'control.dialog_scroll_fade_height': 48,
    'control.dialog_scroll_fade_start': 80,
    'control.dialog_scroll_fade_min_height': 300,
    'control.dialog_scroll_end_space': 24,
    'control.dialog_text_gutter_ratio': 0.2,
    'control.dialog_action_ratio': 0.5,
    'control.dialog_action_ratio_three': 0.25,
    'control.dialog_action_padding_top': 14,
    'control.dialog_action_padding_bottom': 32,
    // v9 Notification members (`notification/_inline-notification.scss`,
    // `_actionable-notification.scss`): the lg inline width and the 48
    // floor, the details/icon/text insets, the ghost action's geometry and
    // its $background-inverse-hover, the toast action's inset and end
    // space, the low-contrast kind outlines at 0.4 of their support role,
    // and the warning glyph's $black-100 inner mark
    'control.notification_inline_width': 736,
    'control.notification_min_height': 48,
    'control.notification_details_inset': 13,
    // At md and up the close and the action sit in flow (_inline-notification.scss:268-310); compact draws the below-md wrap
    'control.notification_details_inset_end': 13,
    'control.notification_icon_top': 14,
    'control.notification_toast_icon_top': 16,
    'control.notification_icon_gap': '{spacing.spacing_05}',
    'control.notification_text_padding_block': 15,
    'control.notification_toast_text_padding_bottom': 23,
    'control.notification_title_gap': '{spacing.spacing_02}',
    'control.notification_action_height': 32,
    'control.notification_action_inset': 0,
    'color.notification_action_container_hover': colorOf('background_inverse_hover'),
    'control.notification_toast_action_inset': 50,
    'control.notification_action_end_space': '{spacing.spacing_03}',
    'color.notification_outline_error': { op: 'alpha', args: ['color.support_error', 0.4] },
    'color.notification_outline_success': { op: 'alpha', args: ['color.support_success', 0.4] },
    'color.notification_outline_info': { op: 'alpha', args: ['color.support_info', 0.4] },
    'color.notification_outline_warning': { op: 'alpha', args: ['color.support_warning', 0.4] },
    'control.notification_outline_width': '{border.width_01}',
    'color.notification_warning_icon_inner': '#000000',
    // v9 Accordion family (`accordion/_accordion.scss`): the 1px
    // $border-subtle rules that hover with the item, the 16 flush inset,
    // the heading's 16 inline padding and $layer-hover, the 2px $focus on
    // every edge, the 16px chevron 2px from the top, the body-01 title 16
    // on, and the content's padding and quarter-end
    'control.accordion_divider_width': '{border.width_01}',
    'color.accordion_divider': colorOf('border_subtle_00'),
    'color.accordion_divider_hover': colorOf('layer_hover_01'),
    'control.accordion_flush_inset': '{spacing.spacing_05}',
    'control.accordion_heading_padding_inline': '{spacing.spacing_05}',
    'color.accordion_heading_label': colorOf('text_primary'),
    'color.accordion_heading_label_disabled': colorOf('text_disabled'),
    'color.accordion_heading_container_hover': colorOf('layer_hover_01'),
    'color.accordion_focus': colorOf('focus'),
    'control.accordion_focus_width': '{focus.width}',
    'control.accordion_icon_size': 16,
    'control.accordion_icon_top': 2,
    'color.accordion_icon': colorOf('icon_primary'),
    'color.accordion_icon_disabled': colorOf('icon_disabled'),
    'type.accordion_title': '{type.body01}',
    'control.accordion_title_gap': '{spacing.spacing_05}',
    'control.accordion_content_padding_top': '{spacing.spacing_03}',
    'control.accordion_content_padding_bottom': '{spacing.spacing_06}',
    'control.accordion_content_padding_end': '{spacing.spacing_12}',
    'control.accordion_content_end_ratio': 0.25,
    // v9 Breadcrumb family (`breadcrumb/_breadcrumb.scss`): compact-body
    // type (label-01 small), 8px items (4 small), the slash in primary
    // text, the current page's label, the overflow's 16x18 link-coloured
    // glyph moved 4 down with a 12x1 underline and the menu's 7px caret in
    // $field, and the 100x16 skeleton
    'type.breadcrumb': '{type.body_compact_01}',
    'type.breadcrumb_small': { type_set: true, font_size: 12, line_height_px: 16, letter_spacing: 0.16, weight: 400, font_family: 'sans' }, // _breadcrumb.scss:33-39 label-01 size under font: inherit; .cds--link keeps body-compact-01's 0.16
    'control.breadcrumb_gap': '{spacing.spacing_03}',
    'control.breadcrumb_gap_small': '{spacing.spacing_02}',
    'color.breadcrumb_separator': colorOf('text_primary'),
    'color.breadcrumb_current': colorOf('text_primary'),
    'control.breadcrumb_link_min_width_small': 12,
    'control.breadcrumb_overflow_width': 16,
    'control.breadcrumb_overflow_height': 18,
    'control.breadcrumb_overflow_height_small': 16,
    'control.breadcrumb_overflow_icon_offset': 4,
    'control.breadcrumb_overflow_underline_width': 12,
    'control.breadcrumb_overflow_caret_size': 7,
    'color.breadcrumb_overflow_icon': colorOf('link_primary'),
    'color.breadcrumb_overflow_icon_hover': colorOf('link_primary_hover'),
    'color.breadcrumb_overflow_icon_active': colorOf('icon_primary'),
    'color.breadcrumb_overflow_caret': colorOf('field_01'),
    'control.breadcrumb_skeleton_width': 100,
    'control.breadcrumb_skeleton_height': '{spacing.spacing_05}',
    // v9 Text list family (`list/_list.scss`): body-01 items (body-02
    // expressive) in primary text, the 16 indent (32 nested with its 4px
    // item padding), and the 16/8/24 marker offsets
    'type.text_list': '{type.body01}',
    'type.text_list_expressive': '{type.body02}',
    'color.text_list_label': colorOf('text_primary'),
    'control.text_list_indent': '{spacing.spacing_05}',
    'control.text_list_nested_indent': '{spacing.spacing_07}', // _list.scss .cds--list--nested margin-inline-start 2rem
    'control.text_list_nested_item_padding': '{spacing.spacing_02}',
    'control.text_list_marker_offset': '{spacing.spacing_05}',
    'control.text_list_nested_marker_offset': '{spacing.spacing_04}', // _list.scss nested square inset-inline-start -$spacing-04
    'control.text_list_ordinal_offset': 24,
    // v9 Contained list family (`contained-list/_contained-list.scss`): the
    // sticky heading-compact header on $layer-background, the disclosed
    // label-01 header on $layer 40 tall, the search's $background with its
    // 1px rule, the body-01 item and its fills, and the action slot's 48
    'type.contained_list_header': '{type.heading_compact_01}',
    'color.contained_list_header_container': colorOf('layer_background_01'),
    'color.contained_list_header_label': colorOf('text_primary'),
    'color.contained_list_divider': colorOf('border_subtle_00'),
    'control.contained_list_padding_inline': '{spacing.spacing_05}',
    'control.contained_list_gap': '{spacing.spacing_05}',
    'type.contained_list_header_disclosed': '{type.label01}',
    'color.contained_list_header_container_disclosed': colorOf('layer_01'),
    'color.contained_list_header_label_disclosed': colorOf('text_secondary'),
    'control.contained_list_header_height_disclosed': '{spacing.spacing_07}', // _contained-list.scss:144-150 block-size $spacing-07
    'color.contained_list_search_container': colorOf('background'),
    'color.contained_list_search_border': colorOf('border_subtle_00'),
    'type.contained_list_item': '{type.body01}',
    'color.contained_list_item_label': colorOf('text_primary'),
    'color.contained_list_item_label_disabled': colorOf('text_disabled'),
    'color.contained_list_item_container_hover': colorOf('layer_hover_01'),
    'color.contained_list_item_container_active': colorOf('layer_active_01'),
    'control.contained_list_action_space': '{spacing.spacing_10}', // _contained-list.scss:241-244 padding-inline-end $spacing-10
    'control.contained_list_icon_size': 16,
    'control.contained_list_icon_gap': '{spacing.spacing_04}', // _contained-list.scss:290-295 .cds--contained-list-item--with-icon .cds--contained-list-item__content column-gap $spacing-04 (v11 amendment 4)
    'control.contained_list_icon_top': 2,
    // v9 CopyButton members (`copy-button/_copy-button.scss`): the icon
    // button on $layer with the layer's hover and active fills
    'color.copy_button_container': colorOf('layer_01'),
    'color.copy_button_container_hover': colorOf('layer_hover_01'),
    'color.copy_button_container_active': colorOf('layer_active_01'),
    // v9 SkipToContent (`header/_header.scss:436-464`): focused 48 tall, 0
    // 16 padding, a 4px $focus border on $background in $text-secondary;
    // the type set is unspecified upstream - compact body, the header's own
    'control.skip_link_height': 48,
    'control.skip_link_padding_inline': '{spacing.spacing_05}',
    'control.skip_link_border_width': '{border.width_04}',
    'color.skip_link_container': colorOf('background'),
    'color.skip_link_label': colorOf('text_secondary'),
    'color.skip_link_border': colorOf('focus'),
    // The link sets no type: it inherits Carbon's reset (html font-size 100%, body line-height 1; _header.scss:27-28,436-464)
    'type.skip_link': { type_set: true, font_size: 16, line_height_px: 16, letter_spacing: 0, weight: 400, font_family: 'sans' },
    // The upstream term is a <button> that resets font-family and font-size but not line-height, so it lays out at the face's normal line height (_definition-tooltip.scss; measured 21 box with a 1 px border)
    'type.definition_term': { type_set: true, font_size: 16, line_height_px: 20, letter_spacing: 0, weight: 400, font_family: 'sans' },
    // v9 follow-ups (`## v9 Choice/Action Follow-Ups`): the selected item's
    // pressed face is the unselected one's; the extended fab's end padding
    // follows its block padding; the popover's 368 ceiling
    // (`_popover.scss:195-218`); the ComboBox's measured clear, input and
    // invalid glyph geometry (`evidence/0160/m4/b10-preflight/carbon-choice-source.json`)
    'color.list_item_container_selected_active': '{color.list_item_container_active}',
    'control.fab_extended_padding_end': '{control.fab_extended_padding}',
    'control.popover_max_width': 368,
    'control.combo_box_clear_size': 24,
    'control.combo_box_clear_inset_end': 45,
    'control.combo_box_input_padding_end': 70,
    'control.combo_box_input_padding_end_invalid': 105,
    'control.combo_box_invalid_icon_inset_end': 82,
    // v10 Tile family (`tile/_tile.scss:39-336, Tile.js:101-482`)
    'color.tile_container': colorOf('layer_01'), // _tile.scss:39-55
    'control.tile_padding': '{spacing.spacing_05}', // _tile.scss:39-55
    'control.tile_min_height': 64, // _tile.scss:39-55
    'control.tile_min_width': 128, // _tile.scss:39-55
    'type.tile': '{type.body_compact_01}', // _tile.scss:39-55
    'color.tile_label': colorOf('text_primary'), // _tile.scss:39-55
    'color.tile_focus': colorOf('focus'), // _tile.scss:39-55
    'control.tile_focus_width': '{focus.width}', // _tile.scss:39-55
    'color.tile_container_hover': colorOf('layer_hover_01'), // _tile.scss:71-74
    'color.tile_label_disabled': colorOf('text_disabled'), // _tile.scss:76-157
    'control.tile_icon_size': 20, // _tile.scss:76-157
    'control.tile_icon_inset': '{spacing.spacing_04}', // _tile.scss:76-157
    'color.tile_icon': colorOf('icon_interactive'), // _tile.scss:76-157
    'control.tile_border_width': '{border.width_01}', // _tile.scss:159-204
    'control.tile_mark_space': '{spacing.spacing_09}', // _tile.scss:159-204
    'control.tile_mark_size': 16, // _tile.scss:159-204
    'control.tile_mark_inset': '{spacing.spacing_05}', // _tile.scss:159-204
    'color.tile_mark': colorOf('icon_secondary'), // _tile.scss:159-204
    'color.tile_mark_selected': colorOf('icon_primary'), // _tile.scss:338-389
    'color.tile_mark_disabled': colorOf('icon_disabled'), // _tile.scss:338-389
    'color.tile_border_selected': colorOf('layer_selected_inverse'), // _tile.scss:338-389
    'color.tile_border_selected_disabled': colorOf('border_disabled'), // _tile.scss:338-389
    'control.tile_chevron_seat': 48, // _tile.scss:206-336
    'color.tile_chevron': colorOf('icon_primary'), // _tile.scss:206-336
    'color.tile_chevron_container_hover': colorOf('layer_hover_01'), // tile/_tile.scss:227,252-255 .cds--tile__chevron--interactive:hover background-color $layer-hover (m6-amend-8)
    // v10 Pagination family (`pagination/_pagination.scss:31-281, _pagination-nav.scss:74-120, _mixins.scss:14-33`)
    'color.pagination_container': colorOf('layer_01'), // _pagination.scss:31-67
    'color.pagination_divider': colorOf('border_subtle_00'), // _pagination.scss:31-67
    'control.pagination_divider_width': '{border.width_01}', // _pagination.scss:31-67
    'type.pagination': '{type.body_compact_01}', // _pagination.scss:31-67
    'color.pagination_label': colorOf('text_primary'), // _pagination.scss:135-212
    'color.pagination_count_label': colorOf('text_secondary'), // _pagination.scss:135-212
    'control.pagination_padding_inline': '{spacing.spacing_05}', // _pagination.scss:135-212
    'control.pagination_text_gap': '{spacing.spacing_05}', // _pagination.scss:135-212
    'control.pagination_select_padding_start': '{spacing.spacing_05}', // _pagination.scss:71-133
    'control.pagination_select_padding_end': 36, // _pagination.scss:71-133
    'color.pagination_select_container_hover': colorOf('layer_hover_01'), // _pagination.scss:71-133
    'color.pagination_button_icon': colorOf('icon_primary'), // _pagination.scss:214-274
    'color.pagination_button_icon_disabled': colorOf('icon_disabled'), // _pagination.scss:214-274
    'color.pagination_button_container_hover': colorOf('layer_hover_01'), // _pagination.scss:214-274
    'control.pagination_collapse_width': 672, // _pagination.scss:53-67
    'type.pagination_nav_page': { type_set: true, font_size: 14, line_height_px: 14, letter_spacing: 0.16, weight: 400, font_family: 'sans' }, // _pagination-nav.scss:74-120
    'type.pagination_nav_page_active': { type_set: true, font_size: 14, line_height_px: 14, letter_spacing: 0.16, weight: 600, font_family: 'sans' }, // _pagination-nav.scss:74-120
    'color.pagination_nav_page_label': colorOf('text_primary'), // _pagination-nav.scss:74-120
    'color.pagination_nav_page_label_disabled': { op: 'alpha', args: ['color.text_secondary', 0.5] }, // _pagination-nav.scss:74-120
    'color.pagination_nav_page_container_hover': colorOf('background_hover'), // _pagination-nav.scss:74-120
    'control.pagination_nav_page_padding_inline': '{spacing.spacing_02}', // _pagination-nav.scss:74-120
    'control.pagination_nav_indicator_width': 16, // _mixins.scss:14-33
    'control.pagination_nav_indicator_height': 4, // _mixins.scss:14-33
    'color.pagination_nav_indicator': colorOf('border_interactive'), // _mixins.scss:14-33
    'color.pagination_nav_focus': colorOf('focus'), // _pagination-nav.scss:74-120
    'control.pagination_nav_focus_width': '{focus.width}', // _pagination-nav.scss:74-120
    'control.pagination_skeleton_width_short': 35, // _pagination.scss:278-281
    'control.pagination_skeleton_width_medium': 70, // _pagination.scss:278-281
    'control.pagination_skeleton_width_long': 105, // _pagination.scss:278-281
    // v10 Tree family (`treeview/_treeview.scss:29-286, TreeNode.js:257-268`)
    'color.tree_node_container': colorOf('layer_01'), // _treeview.scss:29-44
    'color.tree_node_container_hover': colorOf('layer_hover_01'), // _treeview.scss:139-161
    'color.tree_node_container_selected': colorOf('layer_selected_01'), // _treeview.scss:229-247
    'color.tree_node_container_selected_hover': colorOf('layer_selected_hover_01'), // _treeview.scss:229-247
    'color.tree_node_label': colorOf('text_secondary'), // _treeview.scss:29-44
    'color.tree_node_label_hover': colorOf('text_primary'), // _treeview.scss:139-161
    'color.tree_node_label_selected': colorOf('text_primary'), // _treeview.scss:229-247
    'color.tree_node_icon': colorOf('icon_secondary'), // _treeview.scss:216-227
    'color.tree_node_icon_hover': colorOf('icon_primary'), // _treeview.scss:216-227
    'color.tree_node_indicator': colorOf('interactive'), // _treeview.scss:249-262
    'control.tree_node_indicator_width': 4, // _treeview.scss:249-262
    'color.tree_node_container_disabled': colorOf('field_01'), // _treeview.scss:70-103
    'color.tree_node_label_disabled': colorOf('text_disabled'), // _treeview.scss:70-103
    'color.tree_node_icon_disabled': colorOf('icon_disabled'), // _treeview.scss:70-103
    'color.tree_focus': colorOf('focus'), // _treeview.scss:59-68
    'control.tree_focus_width': '{focus.width}', // _treeview.scss:59-68
    'control.tree_node_padding_start': '{spacing.spacing_05}', // _treeview.scss:124-148
    'control.tree_label_padding_end': '{spacing.spacing_05}', // _treeview.scss:124-148
    'control.tree_leaf_padding_block': 7, // _treeview.scss:162-174
    'type.tree_node_label': { type_set: true, font_size: 14, line_height_px: 16.8, letter_spacing: 0.16, weight: 400, font_family: 'sans' }, // _treeview.scss:124-148
    'control.tree_label_text_padding_start': '{spacing.spacing_02}', // _treeview.scss:277-286
    'control.tree_leaf_padding_start': '{spacing.spacing_08}', // _treeview.scss:162-174
    'control.tree_leaf_padding_start_icon': '{spacing.spacing_07}', // _treeview.scss:162-174
    'control.tree_leaf_padding_start_nested_icon': '{spacing.spacing_06}', // _treeview.scss:162-174
    'control.tree_indent': '{spacing.spacing_05}', // TreeNode.js:257-268
    'control.tree_toggle_size': 24, // _treeview.scss:182-214
    'control.tree_toggle_offset': '{spacing.spacing_02}', // _treeview.scss:182-214
    'control.tree_icon_size': 16, // _treeview.scss:216-227
    'control.tree_icon_gap': '{spacing.spacing_03}', // _treeview.scss:216-227
    // v10 Date Picker family (`date-picker/_date-picker.scss:96-339, _flatpickr.scss:94-568, utilities/_box-shadow.scss:14-16`)
    'type.date_picker_value': '{type.code02}', // _date-picker.scss:96-130
    'control.date_picker_range_input_width': 143.5, // _date-picker.scss:236-238
    'control.date_picker_input_width': 288, // _date-picker.scss:86-89 single input inline-size 288px (m6-amend-3)
    'control.date_picker_simple_input_width': 120, // _date-picker.scss:64-68 simple input and label 120px (m6-amend-3)
    'control.date_picker_simple_input_width_message': 152, // _date-picker.scss:70-78 simple invalid/warn input and message 152px (m6-amend-3)
    'control.date_picker_short_input_width': 91.2, // _date-picker.scss:80-84 simple+short input 5.7rem (m6-amend-3)
    'control.date_picker_days_height': 246, // _flatpickr.scss:166-172 dayContainer wrapping flex block-size 246px (m6-amend-3)
    'control.date_picker_calendar_width': 288, // _flatpickr.scss:94-140
    'control.date_picker_calendar_padding_inline': '{spacing.spacing_02}', // _flatpickr.scss:121-133
    'control.date_picker_calendar_padding_top': '{spacing.spacing_02}', // _flatpickr.scss:121-133
    'control.date_picker_calendar_padding_bottom': '{spacing.spacing_03}', // _flatpickr.scss:121-133
    'color.date_picker_calendar_container': colorOf('layer_01'), // _flatpickr.scss:121-133
    'shadow.date_picker_calendar': '{shadow.level_01}', // utilities/_box-shadow.scss:14-16
    'control.date_picker_header_height': 40, // _flatpickr.scss:202-219
    'control.date_picker_nav_size': 40, // _flatpickr.scss:222-258
    'control.date_picker_year_width': 60, // _flatpickr.scss:289-300
    'control.date_picker_weekday_height': 40, // _flatpickr.scss:405-425
    'control.date_picker_day_size': 40, // _flatpickr.scss:458-482
    'type.date_picker_month': '{type.heading_compact_01}', // _flatpickr.scss:202-219
    'type.date_picker_day': '{type.body_compact_01}', // _flatpickr.scss:458-482
    'type.date_picker_day_today': { type_set: true, font_size: 14, line_height_px: 18.00008, letter_spacing: 0.16, weight: 600, font_family: 'sans' }, // _flatpickr.scss:488-508
    'color.date_picker_label': colorOf('text_primary'), // _flatpickr.scss:202-219
    'color.date_picker_nav_icon': colorOf('icon_primary'), // _flatpickr.scss:222-258
    'color.date_picker_nav_icon_disabled': colorOf('icon_disabled'), // _flatpickr.scss:248-258
    'color.date_picker_container_hover': colorOf('layer_hover_01'), // _flatpickr.scss:468-472
    'color.date_picker_year_container_hover': colorOf('background_hover'), // _flatpickr.scss:289-296
    'color.date_picker_day_label_outside': colorOf('text_helper'), // _flatpickr.scss:483-486
    'color.date_picker_day_label_today': colorOf('link_primary'), // _flatpickr.scss:488-508
    'control.date_picker_today_mark_size': 4, // _flatpickr.scss:488-508
    'control.date_picker_today_mark_offset': 7, // _flatpickr.scss:488-508
    'color.date_picker_day_container_selected': colorOf('button_primary'), // _flatpickr.scss:523-535
    'color.date_picker_day_label_selected': colorOf('text_on_color'), // _flatpickr.scss:523-535
    'color.date_picker_day_container_range': colorOf('highlight'), // _flatpickr.scss:518-521
    'color.date_picker_day_label_disabled': colorOf('text_disabled'), // _flatpickr.scss:559-568
    'color.date_picker_day_focus': colorOf('button_primary'), // _flatpickr.scss:474-480
    'color.date_picker_day_focus_selected': colorOf('layer_02'), // _flatpickr.scss:523-535
    'control.date_picker_day_focus_width_selected': '{border.width_01}', // _flatpickr.scss:523-535
    'control.date_picker_day_focus_inset_selected': 3, // _flatpickr.scss:523-535
    // v10 File Uploader family (`file-uploader/_file-uploader.scss:33-445, Filename.js:22-48, FileUploader.Skeleton.js:24-36`)
    'type.file_uploader_title': '{type.heading_compact_01}', // _file-uploader.scss:39-49
    'color.file_uploader_title': colorOf('text_primary'), // _file-uploader.scss:39-49
    'control.file_uploader_title_gap': '{spacing.spacing_03}', // _file-uploader.scss:39-49
    'type.file_uploader_description': '{type.body_compact_01}', // _file-uploader.scss:117-119 type-style('body-compact-01'); probe FileUploader default description 14/18/400/0.16 (m6-amend-4)
    'color.file_uploader_description': colorOf('text_secondary'), // _file-uploader.scss:117-127
    'color.file_uploader_label_disabled': colorOf('text_disabled'), // _file-uploader.scss:47-49,125-127
    'control.file_uploader_list_gap': '{spacing.spacing_05}', // _file-uploader.scss:138-139 .cds--btn ~ .cds--file-container margin-block-start $spacing-05 (the 24 of :134 is the dead .cds--file-btn); probe FileUploader default root 134 = 118 + 16 (m6-amend-4)
    'color.file_uploader_item_container': colorOf('layer_01'), // _file-uploader.scss:147-162
    'control.file_uploader_item_max_width': 320, // _file-uploader.scss:147-162
    'control.file_uploader_item_gap': '{spacing.spacing_03}', // _file-uploader.scss:147-162
    'control.file_uploader_item_row_gap': '{spacing.spacing_04}', // _file-uploader.scss:147-162
    'type.file_uploader_item': '{type.body_compact_01}', // _file-uploader.scss:175-182
    'color.file_uploader_item_label': colorOf('text_primary'), // _file-uploader.scss:175-182
    'control.file_uploader_item_padding_start': '{spacing.spacing_05}', // _file-uploader.scss:175-182
    'control.file_uploader_name_max_width': 280, // _file-uploader.scss:184-208
    'control.file_uploader_name_max_width_invalid': 248, // _file-uploader.scss:193-208
    'color.file_uploader_item_outline_invalid': colorOf('support_error'), // _file-uploader.scss:272-285
    'control.file_uploader_item_outline_width': '{focus.width}', // _file-uploader.scss:272-273 focus-outline('invalid') 2px; probe FileUploaderItem invalid outline 2px solid (m6-amend-4)
    'type.file_uploader_error_title': '{type.helper_text_01}', // _file-uploader.scss:300-305 type-style('helper-text-01'); probe invalid errorTitle 12/16/400/0.32 (m6-amend-4)
    'type.file_uploader_error_body': '{type.helper_text_01}', // _file-uploader.scss:300-305; probe invalid errorBody 12/16/400/0.32 (m6-amend-4)
    'color.file_uploader_error_title': colorOf('text_error'), // _file-uploader.scss:310-312 $text-error; probe #da1e28 (m6-amend-4)
    'color.file_uploader_error_body': colorOf('text_primary'), // _file-uploader.scss:315-317 $text-primary; probe #161616 (m6-amend-4)
    'control.file_uploader_close_size': 24, // _file-uploader.scss:382-411
    'color.file_uploader_close_icon': colorOf('icon_primary'), // _file-uploader.scss:382-411
    'color.file_uploader_close_icon_disabled': colorOf('icon_disabled'), // _file-uploader.scss:382-411
    'color.file_uploader_invalid_icon': colorOf('support_error'), // _file-uploader.scss:376-380
    'control.file_uploader_invalid_icon_gap': 0, // Filename.js:30 renders .cds--file-invalid; the :33-36 margin targets .cds--file--invalid, which nothing carries; probe invalid icon x 268 + 16 = close x 284 (m6-amend-4)
    'color.file_uploader_complete_icon': colorOf('interactive'), // _file-uploader.scss:358-374
    'control.file_uploader_drop_height': 96, // _file-uploader.scss:416-432
    'color.file_uploader_drop_outline': colorOf('border_strong_01'), // _file-uploader.scss:416-432
    'color.file_uploader_drop_outline_disabled': colorOf('button_disabled'), // _file-uploader.scss:429-432
    'color.file_uploader_drop_outline_active': colorOf('focus'), // _file-uploader.scss:436-441
    'control.file_uploader_drop_outline_width_active': '{focus.width}', // _file-uploader.scss:436-441
    'color.file_uploader_drop_label': colorOf('link_primary'), // _file-uploader.scss:64-95
    'color.file_uploader_drop_label_active': colorOf('text_primary'), // _file-uploader.scss:64-95
    'control.file_uploader_skeleton_title_width': 100, // FileUploader.Skeleton.js:24-36
    'control.file_uploader_skeleton_description_width': 225, // FileUploader.Skeleton.js:24-36
    // v10 amendment 4 (m6-amend-4, Plan 0162 U3 probes)
    'control.date_picker_calendar_height': 336, // _flatpickr.scss:132 .flatpickr-calendar.open block-size 336px; probe DatePicker open calendar h 336
    'control.date_picker_month_gap': '{spacing.spacing_02}', // _flatpickr.scss:271-272 .cur-month margin-inline $spacing-02; probe open monthLabel margin 0/4/0/4
    'control.date_picker_year_padding': '{spacing.spacing_02}', // _flatpickr.scss:302 .numInput padding $spacing-02; probe open yearInput pad 4/4/4/4
    'control.file_uploader_description_gap': '{spacing.spacing_05}', // _file-uploader.scss:117-122 label-description margin-block-end $spacing-05; probe FileUploader description marginBottom 16
    'control.file_uploader_state_padding_end': 12, // _file-uploader.scss:338-343 state-container padding-inline-end 12px; probe FileUploaderItem state paddingRight 12
    'control.file_uploader_item_row_gap_medium': '{spacing.spacing_03}', // _file-uploader.scss:247-248 --md gap $spacing-03
    'control.file_uploader_item_row_gap_small': '{spacing.spacing_02}', // _file-uploader.scss:252-253 --sm gap $spacing-02
    'control.file_uploader_item_padding_invalid': 12, // _file-uploader.scss:272-274 --invalid padding 12px 0; probe invalid root paddingTop 12
    'control.file_uploader_item_padding_invalid_medium': '{spacing.spacing_03}', // _file-uploader.scss:282-284 --invalid--md padding $spacing-03 0
    'control.file_uploader_item_padding_invalid_small': '{spacing.spacing_02}', // _file-uploader.scss:278-280 --invalid--sm padding $spacing-02 0
    'control.file_uploader_error_padding_top': '{spacing.spacing_05}', // _file-uploader.scss:286-288 padding-block-start $spacing-05; probe invalid message paddingTop 16
    'control.file_uploader_error_padding_top_medium': 11, // _file-uploader.scss:296-298 padding-block-start 11px
    'control.file_uploader_error_padding_top_small': 7, // _file-uploader.scss:291-293 padding-block-start 7px
    'control.file_uploader_error_padding_inline': '{spacing.spacing_05}', // _file-uploader.scss:300-307 title and supplement padding 0 $spacing-05; probe errorTitle paddingLeft 16
    'color.file_uploader_error_rule': colorOf('border_subtle_00'), // _file-uploader.scss:286-287 border-block-start 1px $border-subtle; probe invalid message borderTopColor #e0e0e0
    'control.file_uploader_drop_padding': '{spacing.spacing_05}', // _file-uploader.scss:415-423 drop-container padding $spacing-05
    'control.file_uploader_drop_max_width': 320, // _file-uploader.scss:64-70 file-browse-btn max-inline-size 320px
    'control.page_header_title_offset_no_breadcrumb': '{spacing.spacing_07}', // PageHeader/_page-header.scss:410-412 title-row--no-breadcrumb-row margin-block-start $spacing-07; probe title titleRow y 34 (queued at U2)
    'control.page_header_buffer_title': '{spacing.spacing_07}', // _page-header.scss:391-394 last-row-buffer--active block-size $spacing-07; probe title root 105 = 32 + 40 + 32 + 1 (queued at U2)
    'control.page_header_tags_height': 44, // probe PageHeader default / tags navigationRow height 44 (queued at U2)
    'control.pagination_select_indicator_end': 16, // select/_select.scss:269-271 inline arrow inset-inline-end $spacing-03 plus the pagination arrow's translate(-0.5rem) (queued at U2)
    // v10 amendment 7 (m6-amend-7, U4a)
    'control.page_header_breadcrumb_ratio': 0.6, // PageHeader/_page-header.scss:36-39 $left-section-std-width 60%; :167-171 a breadcrumb row with page actions and no action bar is 0.6 * (100% + 2 * $spacing-05); :232-242,299-304 its action column 40%, the breadcrumb column the rest; probe PageHeader default breadcrumbRow 748.796875, breadcrumbColumn 449.28125, breadcrumbList 417.28125
    // v10 amendment 8 (m6-amend-8, U4c)
    'control.page_header_breadcrumb_ratio_sm': 0.75, // PageHeader/_page-header.scss:38 $left-section-alt-width 75%; :287-297 below md the breadcrumb column of a row with an action bar takes it, and the row has one below md (PageHeader.js:205 innerWidth / 16 < md, :310); probe PageHeader@375 default and breadcrumbs breadcrumbColumn 240, actionColumn 80, breadcrumbList 208 in a 320 body
    'control.page_header_breadcrumb_back_offset': 1.90625, // BreadcrumbWithOverflow/_breadcrumb-with-overflow.scss:66-75 below md only the back link and the last item draw, inline-flex, vertical-align middle in the ol's body-compact-01 line box (@carbon/styles breadcrumb/_breadcrumb.scss:25-33 display inline below md); probe PageHeader@375 backItem y 13.906 in a list at y 12
    'control.page_header_breadcrumb_back_height': 16.96875, // the same line box: probe PageHeader@375 backLink height 16.96875 (the 16 glyph in the link's 1lh icon box, link/_link.scss:139-143), breadcrumbList height 18.875 = 1.90625 + 16.96875
    // v10 amendment 6 (m6-amend-6, queued at U4)
    'control.tree_label_offset': 2, // form/_form.scss .cds--label is inline-block, so the tree's label sits in a line box with the page strut; fidelity every TreeView state label y 2, tree y 26 (ours 0 / 24)
    'type.page_header_breadcrumb': '{type.label01}', // PageHeader/_page-header.scss:320-324 __breadcrumb type-style label-01, :342-347 its items and links label-01; fidelity breadcrumb height 15.98
    'control.page_header_breadcrumb_padding_top': '{spacing.spacing_04}', // _page-header.scss:320-324 __breadcrumb padding-block-start $spacing-04; fidelity breadcrumb y 12
    'control.page_header_title_icon_offset': 0.78125, // _page-header.scss:487-495 the icon sits in an inline wrapper, vertical-align middle in the heading-04 line box, then translateY(-$spacing-01); fidelity icon titleIcon y 44.78125 = 32 + 12 + 0.78125
    // v10 amendment 5 (m6-amend-5, queued at U3)
    'color.date_picker_input_outline_disabled': colorOf(null), // date-picker/_date-picker.scss:116-118 input:disabled border-block-end 1px solid transparent; focus run borderBottomColor rgba(0,0,0,0)
    'color.date_picker_input_container_readonly': colorOf(null), // _date-picker.scss:307-308 input[readonly] background transparent; focus run backgroundColor rgba(0,0,0,0)
    'color.date_picker_input_outline_readonly': colorOf('border_subtle_00'), // _date-picker.scss:307-309 input[readonly] border-block-end-color $border-subtle; focus run borderBottomColor rgb(224,224,224)
    // v10 Card family (`Card/_card.scss:22-163, ProductiveCard/_productive-card.scss:18-113, Card.js:20-170`)
    'color.card_container': colorOf('layer_01'), // _card.scss:22-26
    'color.card_label': colorOf('text_primary'), // _card.scss:84-94
    'control.card_border_width': '{border.width_01}', // _card.scss:22-26
    'color.card_outline_clickable': colorOf('border_tile_01'), // _card.scss:28-33
    'color.card_container_hover': colorOf('layer_hover_01'), // _card.scss:39-41
    'color.card_focus': colorOf('focus'), // _card.scss:35-37
    'control.card_focus_width': '{focus.width}', // _card.scss:35-37
    'control.card_padding': '{spacing.spacing_05}', // _card.scss:64-67
    'control.card_header_padding_bottom_label': '{spacing.spacing_03}', // _card.scss:69-75
    'control.card_actions_space': '{spacing.spacing_03}', // _card.scss:135-137
    'type.card_label': '{type.label01}', // _card.scss:84-88
    'type.card_description': '{type.label01}', // _card.scss:90-94
    'type.card_title': '{type.heading_compact_02}', // _productive-card.scss:22-28
    'type.card_title_large': '{type.heading03}', // _productive-card.scss:26-28
    'control.card_text_gap': '{spacing.spacing_01}', // _card.scss:87,93
    'type.card_body': '{type.body_compact_01}', // _card.scss:96-101
    'control.card_body_padding_top': '{spacing.spacing_03}', // _productive-card.scss:30-32
    'color.card_divider': colorOf('border_subtle_01'), // _productive-card.scss:34-38
    'control.card_divider_width': '{border.width_01}', // _productive-card.scss:34-38
    'control.card_actions_height': 32, // _productive-card.scss:44-58
    'control.card_action_padding_inline': '{spacing.spacing_04}', // _productive-card.scss:53-58
    'control.card_actions_offset': '{spacing.spacing_02}', // _productive-card.scss:94-101
    'control.card_action_divider_height': 24, // _productive-card.scss:60-66
    'control.card_action_divider_width': 0.8, // _productive-card.scss:60-66
    'color.card_action_divider': colorOf('layer_hover_01'), // _productive-card.scss:60-66
    // v10 Empty State family (`EmptyStates/_empty-state.scss:14-86, EmptyStateContent.js:25-40`)
    'type.empty_state_title': '{type.heading03}', // _empty-state.scss:20-45
    'type.empty_state_title_small': '{type.body_compact_02}', // _empty-state.scss:36-45
    'type.empty_state_subtitle': '{type.body01}', // _empty-state.scss:28-45
    'type.empty_state_subtitle_small': '{type.label01}', // _empty-state.scss:42-45
    'color.empty_state_title': colorOf('text_primary'), // _empty-state.scss:16-19
    'color.empty_state_subtitle': colorOf('text_secondary'), // _empty-state.scss:28-34
    'control.empty_state_title_gap': '{spacing.spacing_03}', // _empty-state.scss:20-41
    'control.empty_state_subtitle_gap': '{spacing.spacing_05}', // _empty-state.scss:28-45
    'control.empty_state_illustration_size': '{spacing.spacing_11}', // _empty-state.scss:51-56
    'control.empty_state_illustration_size_small': '{spacing.spacing_10}', // _empty-state.scss:58-61
    'control.empty_state_illustration_gap': '{spacing.spacing_05}', // _empty-state.scss:48-50
    'control.empty_state_action_gap': '{spacing.spacing_05}', // _empty-state.scss:79-86
    // v10 Page Header family (`PageHeader/_page-header.scss:41-778, PageHeader.js:291-340`)
    'color.page_header_container': colorOf('background'), // _page-header.scss:41-143
    'color.page_header_container_scrolled': colorOf('layer_01'), // _page-header.scss:41-107
    'color.page_header_shadow': colorOf('layer_accent_01'), // _page-header.scss:56-107
    'control.page_header_padding_inline': '{spacing.spacing_07}', // _page-header.scss:141-143
    'control.page_header_breadcrumb_height': 40, // _page-header.scss:144-156
    'control.page_header_breadcrumb_gap': '{spacing.spacing_02}', // _page-header.scss:335-340
    'color.page_header_bar_collapsed': colorOf('layer_01'), // _page-header.scss:735-778
    'control.page_header_row_gap': '{spacing.spacing_05}', // _page-header.scss:369-377
    'type.page_header_title': '{type.heading04}', // _page-header.scss:465-470
    'color.page_header_title': colorOf('text_primary'), // _page-header.scss:465-470
    'control.page_header_title_min_height': 40, // _page-header.scss:469-470
    'control.page_header_title_icon_size': '{size.icon_01}', // probe PageHeader.json icon state: the renderIcon glyph renders 16 (m6-amend-1)
    'control.page_header_title_icon_gap': '{spacing.spacing_04}', // _page-header.scss:488-489
    'type.page_header_subtitle': '{type.body01}', // _page-header.scss:566-598
    'color.page_header_subtitle': colorOf('text_primary'), // _page-header.scss:566-598
    'control.page_header_subtitle_gap': '{spacing.spacing_03}', // _page-header.scss:554-565
    'control.page_header_tags_padding_block': '{spacing.spacing_02}', // _page-header.scss:641-663
    'control.page_header_tags_padding_end': '{spacing.spacing_07}', // _page-header.scss:647-656
    'color.page_header_divider': colorOf('border_subtle_00'), // _page-header.scss:114 .c4p--page-header border-block-end 1px solid $border-subtle-00 (m6-amend-2)
    // v10 Tearsheet family (`Tearsheet/_tearsheet.scss:34-595, ActionSet/_action-set.scss:22-124, TearsheetShell.js:208-330`)
    'control.tearsheet_inset_inline': '{spacing.spacing_10}', // _tearsheet.scss:288-322
    'control.tearsheet_inset_top': 90, // _tearsheet.scss:196-322
    'control.tearsheet_inset_top_lower': 130, // _tearsheet.scss:196-322
    'control.tearsheet_stack_offset': '{spacing.spacing_05}', // _tearsheet.scss:70-88
    'control.tearsheet_enter_offset': 500, // _tearsheet.scss:34-63
    'control.tearsheet_header_height': '{spacing.spacing_11}', // _tearsheet.scss:292-322
    'control.tearsheet_header_padding_end': '{spacing.spacing_11}', // _tearsheet.scss:410-424
    'control.tearsheet_header_padding_block': '{spacing.spacing_06}', // _tearsheet.scss:317-318 wide header padding $spacing-06 $spacing-07 (m6-amend-2)
    'control.tearsheet_header_padding_inline': '{spacing.spacing_07}', // _tearsheet.scss:317-318 wide header padding $spacing-06 $spacing-07 (m6-amend-2)
    'color.tearsheet_header_container': colorOf('layer_01'), // _tearsheet.scss:320 wide header background-color $layer (m6-amend-2)
    'type.tearsheet_heading': '{type.heading04}', // _tearsheet.scss:292-434
    'control.tearsheet_description_gap': '{spacing.spacing_05}', // _tearsheet.scss:380-402
    'control.tearsheet_description_max_ratio': 0.6, // _tearsheet.scss:380-402
    'type.tearsheet_description': '{type.body_compact_01}', // _tearsheet.scss:385-390 type-style body-compact-01 (m6-amend-2)
    'control.tearsheet_navigation_gap': '{spacing.spacing_04}', // _tearsheet.scss:432-434
    'control.tearsheet_influencer_width': 256, // _tearsheet.scss:455-470
    'control.tearsheet_influencer_width_wide': 320, // _tearsheet.scss:480-489
    'color.tearsheet_influencer_container': colorOf('layer_01'), // _tearsheet.scss:485-489 influencer background $layer (m6-amend-2)
    'color.tearsheet_divider': colorOf('border_subtle_01'), // _tearsheet.scss:455-457
    'control.tearsheet_divider_width': '{border.width_01}', // _tearsheet.scss:455-457
    'color.tearsheet_main_container': colorOf('background'), // _tearsheet.scss:471-489
    'color.tearsheet_actions_container': colorOf('background'), // ActionSet/_action-set.scss:22-124
    'control.tearsheet_action_height': '{spacing.spacing_11}', // _tearsheet.scss:291-296 wide expressive action block-size $spacing-11 (m6-amend-2)
    'control.tearsheet_action_padding_top': '{spacing.spacing_05}', // ActionSet/_action-set.scss:22-124
    'control.tearsheet_action_padding_bottom': '{spacing.spacing_07}', // ActionSet/_action-set.scss:22-124
    'control.tearsheet_action_max_width': 232, // ActionSet/_action-set.scss:22-124
    // v10 Folded family (`toggletip/_toggletip.scss:51-53`, `utilities/_focus-outline.scss:16-21`, `tag/_tag.scss:30-42`)
    'control.toggletip_focus_width': '{border.width_01}', // utilities/_focus-outline.scss:16-21
    'control.toggletip_focus_offset': 0, // utilities/_focus-outline.scss:16-21
    'control.tag_height_large': 32, // tag/_tag.scss:30-42
    // v11 Header family (`ui-shell/header/_header.scss:29-438`, `ui-shell/header-panel/_header-panel.scss:22-41`, `ui-shell/side-nav/_side-nav.scss:466-486`, `ui-shell/content/_content.scss:16-20`; probes `recipes/probe/Header*.cells.txt`, `Content.cells.txt`, U5)
    'color.header_container': colorOf('background'), // _header.scss:37 .cds--header background-color $background
    'color.header_border': colorOf('border_subtle_00'), // _header.scss:39 border-block-end 1px solid $border-subtle; :216-226 the nav divider; :89-94 the active action's inline borders; _header-panel.scss:36-38
    'control.header_height': 48, // _header.scss:38 block-size mini-units(6), _functions.scss:11-19 0.5rem each
    'type.header_name': { type_set: true, font_size: 14, line_height_px: 20, letter_spacing: 0.1, weight: 600, font_family: 'sans' }, // _header.scss:158-176 body-compact-01 at weight 600, letter-spacing 0.1px, line-height 1.25rem; probe 14/20/600/0.1
    'type.header_name_prefix': { type_set: true, font_size: 14, line_height_px: 20, letter_spacing: 0.1, weight: 400, font_family: 'sans' }, // _header.scss:183-185 the prefix at weight 400 in the name's line
    'color.header_name_label': colorOf('text_primary'), // _header.scss:187-195 color $text-primary at rest and on hover
    'control.header_name_padding_start': '{spacing.spacing_05}', // _header.scss:163 padding 0 mini-units(4) 0 mini-units(2): start 16
    'control.header_name_padding_end': '{spacing.spacing_07}', // _header.scss:163 end mini-units(4) = 32
    'control.header_name_padding_end_sm': '{spacing.spacing_05}', // _header.scss:173-175 below md padding 0 $spacing-05; probe Header@375 16
    'control.header_name_padding_start_toggle': '{spacing.spacing_03}', // _header.scss:197-200 after a shown menu toggle padding-inline-start 8px
    'control.header_name_focus_width': '{border.width_02}', // _header.scss:164,178-181 border 2px solid transparent, $focus on focus
    'control.header_nav_padding_start': '{spacing.spacing_05}', // _header.scss:205-213 padding-inline-start mini-units(2), drawn from lg
    'control.header_nav_divider_height': 24, // _header.scss:216-226 ::before block-size 24px, inline-size 1px, centered on the block axis
    'control.header_menu_item_padding_inline': '{spacing.spacing_05}', // _header.scss:239-262 padding 0 mini-units(2)
    'control.header_menu_item_focus_width': '{border.width_02}', // _header.scss:245,277-280 border 2px solid transparent, $focus on focus
    'control.header_menu_item_indicator_width': 3, // _header.scss:299-308 ::after block-size 3px, inline-size calc(100% + 4px) at -2px; :315-323 in a menu inline-size 3px
    'type.header_menu_item': { type_set: true, font_size: 14, line_height_px: 18, letter_spacing: 0, weight: 400, font_family: 'sans' }, // _header.scss:250-254 14px, weight 400, letter-spacing 0, line-height 1.125rem
    'color.header_menu_item_label': colorOf('text_secondary'), // _header.scss:249 color $text-secondary; :294-297 the current class (0,1,0) loses to a.cds--header__menu-item (0,1,1), probe current #525252
    'color.header_menu_item_label_hover': colorOf('text_primary'), // _header.scss:264-269
    'color.header_menu_item_label_active': colorOf('text_primary'), // _header.scss:271-275
    'color.header_menu_item_container': colorOf('background'), // _header.scss:246
    'color.header_menu_item_container_hover': colorOf('background_hover'), // _header.scss:264-269
    'color.header_menu_item_container_active': colorOf('background_active'), // _header.scss:271-275
    'color.header_menu_item_indicator': colorOf('border_interactive'), // _header.scss:299-308,315-334
    'control.header_action_size': 48, // _header.scss:48-61 block-size and inline-size mini-units(6); below md min-inline-size $spacing-09, the same 48
    'control.header_action_icon_size': '{size.icon_02}', // the 20px glyphs the actions and the menu button draw (HeaderMenuButton.tsx `<Menu size={20} />`); probe 20
    'color.header_action_icon': colorOf('icon_secondary'), // _header.scss:114-116
    'color.header_action_icon_hover': colorOf('icon_primary'), // _header.scss:125-130
    'color.header_action_icon_active': colorOf('icon_primary'), // _header.scss:118-123
    'color.header_action_icon_selected': colorOf('icon_primary'), // _header.scss:96-98,118-123
    'color.header_action_container_hover': colorOf('background_hover'), // _header.scss:83-87
    'color.header_action_container_active': colorOf('background_active'), // _header.scss:105-107
    'color.header_action_container_selected': colorOf('layer_01'), // _header.scss:89-94 the active action background $layer
    'color.header_menu_button_icon': colorOf('icon_primary'), // _header.scss:132-141 .cds--header__menu-trigger > svg fill $icon-primary
    'color.header_menu_arrow': colorOf('icon_secondary'), // _header.scss:422-428
    'color.header_menu_arrow_hover': colorOf('icon_primary'), // _header.scss:286-291 a.cds--header__menu-item:hover > svg fill $icon-primary (0,2,2) beats .cds--header__menu-arrow; the arrow is the link's own svg (HeaderMenu.js:134)
    'color.header_menu_arrow_active': colorOf('icon_primary'), // _header.scss:282-284 a.cds--header__menu-item:active > svg fill $icon-primary
    'control.header_menu_arrow_gap': '{spacing.spacing_03}', // _header.scss:424 margin-inline-start mini-units(1)
    'color.header_menu_container': colorOf('layer_01'), // _header.scss:349-355 the open title, :369-387 the open list and its items, background-color $layer
    'control.header_menu_width': 200, // _header.scss:377 inline-size mini-units(25)
    'control.header_menu_item_height': 48, // _header.scss:418-420 block-size mini-units(6)
    'shadow.header_menu': { shadow: true, layers: [{ x: 0, y: 4, blur: 8, spread: 0, color: 'rgba(0, 0, 0, 0.5)' }] }, // _header.scss:376 box-shadow 0 4px 8px 0 rgb(0 0 0 / 50%)
    'color.header_submenu_item_container_hover': colorOf('layer_hover_01'), // _header.scss:389-396
    'color.header_submenu_item_container_active': colorOf('layer_active_01'), // _header.scss:398-403
    'color.header_submenu_item_container_selected': colorOf('layer_selected_01'), // _header.scss:405-416
    'color.header_submenu_item_container_selected_hover': colorOf('layer_selected_hover_01'), // _header.scss:411-415
    'color.header_panel_container': colorOf('layer_01'), // _header-panel.scss:27
    'color.header_panel_label': colorOf('text_secondary'), // _header-panel.scss:28
    'control.header_panel_width': 256, // _header-panel.scss:36-41 expanded inline-size mini-units(32)
    'control.header_side_nav_items_space': '{spacing.spacing_07}', // _side-nav.scss:466-476 below lg margin-block-end 32px
    'control.header_side_nav_divider_inset': '{spacing.spacing_05}', // _side-nav.scss:478-486 the divider 16px in from each side, 16px under the list
    'control.content_padding': '{spacing.spacing_07}', // _content.scss:16-20 padding 2rem
    'color.content_label': colorOf('text_primary'), // _content.scss:18
    // v11 amendment 2 Navigation family (`ui-shell/side-nav/_side-nav.scss:26-561`; probes `recipes/probe/SideNav*.cells.txt`, U6)
    'color.side_nav_container': colorOf('background'), // _side-nav.scss:35 .cds--side-nav background-color $background
    'color.side_nav_overlay': colorOf('overlay'), // _side-nav.scss:90-101 below lg the active overlay background-color $overlay
    'color.side_nav_link_label': colorOf('text_secondary'), // _side-nav.scss:36,216,364-375 color $text-secondary
    'color.side_nav_link_label_hover': colorOf('text_primary'), // _side-nav.scss:157-183 :hover color $text-primary
    'color.side_nav_link_label_selected': colorOf('text_primary'), // _side-nav.scss:275-294,325-334,388-392 the current link and the active menu $text-primary
    'color.side_nav_link_container_hover': colorOf('background_hover'), // _side-nav.scss:157-173,224-229 :hover background-color $background-hover
    'color.side_nav_link_container_selected': colorOf('background_selected'), // _side-nav.scss:275-279,325-334,382-386 background-color $background-selected
    'color.side_nav_menu_container_selected_hover': colorOf('background_selected'), // _side-nav.scss:268-272 the active menu's :hover keeps $background-selected
    'color.side_nav_link_indicator': colorOf('border_interactive'), // _side-nav.scss:281-288,394-402 ::before 3px $border-interactive
    'color.side_nav_icon': colorOf('icon_secondary'), // _side-nav.scss:420-424 .cds--side-nav__icon > svg fill $icon-secondary
    'color.side_nav_icon_selected': colorOf('icon_primary'), // _side-nav.scss:296-298 the active menu's icons fill $icon-primary
    'color.side_nav_divider': colorOf('border_subtle_00'), // _side-nav.scss:192-197 background-color $border-subtle
    'control.side_nav_width': 256, // _side-nav.scss:48-50,73-75 inline-size mini-units(32)
    'control.side_nav_rail_width': 48, // _side-nav.scss:37,65-67 inline-size mini-units(6)
    'control.side_nav_items_padding_top': '{spacing.spacing_05}', // _side-nav.scss:130-135 padding 1rem 0 0
    'control.side_nav_link_height': 32, // _side-nav.scss:214-215,314-319,352 block-size and min-block-size mini-units(4)
    'control.side_nav_link_height_large': 48, // _side-nav.scss:259-261,360-362 the large item mini-units(6)
    'control.side_nav_link_padding_inline': '{spacing.spacing_05}', // _side-nav.scss:214,351 padding 0 mini-units(2)
    'control.side_nav_menu_link_padding_start': '{spacing.spacing_07}', // _side-nav.scss:314-319 padding-inline-start mini-units(4)
    'control.side_nav_menu_link_padding_start_icon': 72, // _side-nav.scss:321-324 after the menu's icon padding-inline-start mini-units(9)
    'control.side_nav_indicator_width': 3, // _side-nav.scss:281-288,394-402 ::before inline-size 3px
    'control.side_nav_icon_size': '{size.icon_01}', // _side-nav.scss:247-251,420-424 the glyphs block-size and inline-size mini-units(2)
    'control.side_nav_icon_gap': '{spacing.spacing_06}', // _side-nav.scss:416-418 margin-inline-end mini-units(3)
    'control.side_nav_divider_margin_block': '{spacing.spacing_03}', // _side-nav.scss:192-197 margin $spacing-03 $spacing-05
    'control.side_nav_divider_inset': '{spacing.spacing_05}', // _side-nav.scss:192-197 margin $spacing-03 $spacing-05
    'control.header_side_nav_item_min_height': 32, // _side-nav.scss:339-358 .cds--side-nav a.cds--header__menu-item min-block-size mini-units(4); form.compact and form.medium give the target floor
    'type.side_nav_link': { type_set: true, font_size: 14, line_height_px: 20, letter_spacing: 0.1, weight: 600, font_family: 'sans' }, // _side-nav.scss:346,364-375 heading-compact-01's weight 600 on the link, the text 14px, line-height 1.25rem, letter-spacing 0.1px
    'type.side_nav_menu_link': { type_set: true, font_size: 14, line_height_px: 20, letter_spacing: 0.1, weight: 400, font_family: 'sans' }, // _side-nav.scss:314-319 font-weight 400 in a menu, :364-375 the text
    'type.side_nav_menu_title': { type_set: true, font_size: 14, line_height_px: 18, letter_spacing: 0.16, weight: 600, font_family: 'sans' }, // _side-nav.scss:206-222 heading-compact-01 on the menu's button; :339-358 on the header links inside the side navigation
    // v11 amendment 3 (plan 0162 U7): the structured list family (`structured-list/_structured-list.scss`, `_mixins.scss`)
    'color.structured_list_border': colorOf('border_subtle_00'), // _structured-list.scss:72-82 border-block-start / the last row's border-block-end 1px $border-subtle
    'color.structured_list_row_container_hover': colorOf('layer_hover_01'), // _structured-list.scss:94-112 a selection row's :hover border-color and background-color $layer-hover
    'color.structured_list_row_container_selected': colorOf('layer_selected_01'), // _structured-list.scss:114-125 the selected row's border-color and background-color $layer-selected, and the next row's rule
    'color.structured_list_head_label': colorOf('text_primary'), // _structured-list.scss:157-169 .cds--structured-list-th color $text-primary
    'color.structured_list_cell_label': colorOf('text_secondary'), // _structured-list.scss:176-187 .cds--structured-list-td color $text-secondary; the radio glyph takes it (currentColor)
    'color.structured_list_cell_label_selected': colorOf('text_primary'), // _structured-list.scss:127-150 a selected or hovered selection row's cells $text-primary
    'color.structured_list_check': colorOf('icon_primary'), // _structured-list.scss:194-201 the checked input's next cell's .cds--structured-list-svg fill $icon-primary (transparent otherwise, :207-209)
    'control.structured_list_head_padding_top': '{spacing.spacing_05}', // _mixins.scss:41-43 padding-th $spacing-05 $spacing-03 $spacing-03
    'control.structured_list_head_padding_bottom': '{spacing.spacing_03}', // _mixins.scss:41-43 padding-th
    'control.structured_list_head_height': 40, // _structured-list.scss:157-169 .cds--structured-list-th block-size 2.5rem (a table cell's floor: condensed 8 + 18 + 8 draws 40)
    'control.structured_list_cell_padding_top': '{spacing.spacing_05}', // _mixins.scss:49-51 padding-td $spacing-05 $spacing-03 $spacing-06 $spacing-03
    'control.structured_list_cell_padding_bottom': '{spacing.spacing_06}', // _mixins.scss:49-51 padding-td
    'control.structured_list_padding_inline': '{spacing.spacing_03}', // _mixins.scss:41-51 padding-inline $spacing-03 on the head and body cells
    'control.structured_list_padding_start': '{spacing.spacing_05}', // _structured-list.scss:47-55 the first column's padding-inline-start 1rem
    'control.structured_list_padding_condensed': '{spacing.spacing_03}', // _structured-list.scss:40-45, _mixins.scss:25-27 condensed padding $structured-list-padding * 0.25 all round
    'control.structured_list_flush_padding_end': '{spacing.spacing_05}', // _structured-list.scss:57-69 flush padding-inline 0 1rem
    'control.structured_list_selection_padding_inline': '{spacing.spacing_05}', // _structured-list.scss:22-25, _mixins.scss:30-36 selection padding-inline $structured-list-padding * 0.5
    'control.structured_list_marker_column': '{spacing.spacing_07}', // _structured-list.scss:210-214 the checkmark cell inline-size $spacing-07; :275-281 the radio cell inline-size $spacing-07
    'control.structured_list_icon_top': '{spacing.spacing_01}', // _structured-list.scss:189-192,270-273 the glyphs' margin-block-start $spacing-01
    'control.structured_list_row_min_height': 0, // no upstream floor: a condensed selection row draws 8 + 20 + 8 (_structured-list.scss:40-45); form.compact and form.medium give the target floor
    'control.structured_list_skeleton_bar_height': 16, // _structured-list.scss:247-254 the skeleton span block-size 1rem
    'control.structured_list_skeleton_bar_ratio': 0.75, // _structured-list.scss:247-254 the skeleton span inline-size 75%
    'control.structured_list_skeleton_column_first': 0.08, // _structured-list.scss:233-235 th:first-child inline-size 8% (the table scales the three to its width)
    'control.structured_list_skeleton_column_second': 0.3, // _structured-list.scss:237-239 th:nth-child(3n + 2) inline-size 30%
    'control.structured_list_skeleton_column_third': 0.15, // _structured-list.scss:241-243 th:nth-child(3n + 3) inline-size 15%
    // v11 amendment 4 (plan 0162 U8t, the M7 gate's wave)
    'control.structured_list_cell_max_width': 576, // _structured-list.scss:176-187 .cds--structured-list-td max-inline-size 36rem: caps a cell's max-content share of its column, not the column
    'control.tag_set_dialog_height_ratio': 0.9, // TagSet/_tag-set.scss:89-94 .c4p--tag-set-modal__container from breakpoint(md) block-size 90%: a height, not a maximum
    'control.tag_set_dialog_max_height': 450, // TagSet/_tag-set.scss:89-94 the same rule's max-block-size 450px
    'type.structured_list_head': '{type.heading_compact_01}', // _structured-list.scss:157-169 type-style('heading-compact-01'), font-weight 600
    'type.structured_list_cell': '{type.body01}', // _structured-list.scss:176-187 type-style('body-01')
    // v12: the data table family (plan 0162 U9; probes `recipes/probe/{DataTable,Table*,DataTableSkeleton}.cells.txt`)
    'color.data_table_head_container': colorOf('layer_accent_01'), // data-table/_data-table.scss:132-136,239-243 thead and th background-color $layer-accent; sort/_data-table-sort.scss:39-56 the sort button's
    'color.data_table_head_label': colorOf('text_primary'), // _data-table.scss:239-243 th color $text-primary; sort/_data-table-sort.scss:46
    'color.data_table_container': colorOf('layer_01'), // _data-table.scss:138-143 tbody background-color $layer; :255-265 a cell's border-block-start 1px $layer; zebra odd rows' rule (:406-411)
    'color.data_table_cell_label': colorOf('text_secondary'), // _data-table.scss:255-265 td color $text-secondary
    'color.data_table_cell_label_hover': colorOf('text_primary'), // _data-table.scss:163-168 tr:hover td color $text-primary; :539-548 a selected row's cells
    'color.data_table_border': colorOf('border_subtle_01'), // _data-table.scss:255-265 td border-block-end 1px $border-subtle-01; expandable/_data-table-expandable.scss:202-204 the expand cell's
    'color.data_table_expand_border': colorOf('border_subtle_00'), // expandable/_data-table-expandable.scss:26-28,73-75,113-117 a parent row's and its child row's rules 1px $border-subtle
    'color.data_table_row_container_hover': colorOf('layer_hover_01'), // _data-table.scss:157-168 tbody tr:hover background-color and rules $layer-hover (it also outranks the selected row's hover, :609-614); expandable/_data-table-expandable.scss:153-173 a hovered parent's child row, :438-446 a selected parent's child row
    'color.data_table_row_container_selected': colorOf('layer_selected_01'), // _data-table.scss:550-555 tr.cds--data-table--selected background-color $layer-selected; :576-580 the last selected row's rule
    'color.data_table_row_border_selected': colorOf('layer_active_01'), // _data-table.scss:539-548 a selected row's cells border-block-end 1px $layer-active
    'color.data_table_row_border_selected_hover': colorOf('layer_selected_hover_01'), // _data-table.scss:599-607 a hovered selected row's rules $data-table-column-hover (_vars.scss:13 $layer-selected-hover)
    'color.data_table_row_border_selected_first': colorOf('border_subtle_selected_01'), // _data-table.scss:558-565 the first selected row's border-block-start 1px $border-subtle-selected
    'color.data_table_zebra_container': colorOf('layer_accent_01'), // _data-table.scss:413-427 zebra even rows background-color and rules $layer-accent
    'color.data_table_sort_container_hover': colorOf('layer_selected_hover_01'), // sort/_data-table-sort.scss:62-64 .cds--table-sort:hover background $data-table-column-hover
    'color.data_table_sort_container_active': colorOf('layer_selected_hover_01'), // sort/_data-table-sort.scss:180-182 .cds--table-sort--active background $data-table-column-hover
    'color.data_table_sort_icon': colorOf('icon_primary'), // sort/_data-table-sort.scss:172-178,200-208 the arrows' fill $icon-primary
    'color.data_table_expand_icon': colorOf('layer_selected_inverse'), // expandable/_data-table-expandable.scss:308-312 .cds--table-expand__svg fill $layer-selected-inverse
    'color.data_table_header_container': colorOf('layer_01'), // _data-table.scss:88-92 .cds--data-table-header background-color $layer
    'color.data_table_title': colorOf('text_primary'), // _data-table.scss:103-107 the title color $text-primary
    'color.data_table_description': colorOf('text_secondary'), // _data-table.scss:109-121 the description color $text-secondary
    'color.data_table_skeleton_head_bar': colorOf('skeleton_element'), // skeleton/_data-table-skeleton.scss:49-51 th span background $skeleton-element
    'color.data_table_batch_container': colorOf('background_brand'), // action/_data-table-action.scss:341-358,459-470 .cds--batch-actions and .cds--batch-summary background-color $background-brand
    'color.data_table_batch_label': colorOf('text_on_color'), // action/_data-table-action.scss:378-383,459-470 the summary's and the actions' color $text-on-color; :436-449 the cancel's rule
    'color.data_table_batch_icon': colorOf('icon_on_color'), // action/_data-table-action.scss:392-396 the actions' icon fill $icon-on-color
    'color.data_table_batch_action_hover': colorOf('button_primary_hover'), // the batch actions are primary buttons (TableBatchAction.js): button/_button.scss primary :hover $button-primary-hover (probe #0050e6)
    'color.data_table_batch_focus': colorOf('layer_01'), // action/_data-table-action.scss:415-419 the actions' :focus outline 2px solid $layer, offset -2px
    'color.data_table_toolbar_container': colorOf('layer_01'), // action/_data-table-action.scss:30-54 .cds--table-toolbar background-color $layer
    'color.data_table_toolbar_icon': colorOf('icon_primary'), // action/_data-table-action.scss:272-277 .cds--toolbar-action__icon fill $icon-primary
    'color.data_table_toolbar_action_hover': colorOf('field_hover_01'), // action/_data-table-action.scss:224-228 .cds--toolbar-action:hover background-color $field-hover
    'color.data_table_toolbar_action_open': colorOf('layer_02'), // action/_data-table-action.scss:230-238 .cds--toolbar-action[aria-expanded='true'] background-color $layer-02
    'color.data_table_toolbar_menu_container': colorOf('layer_02'), // action/_data-table-action.scss:282-285 .cds--toolbar-action__menu background-color $layer-02
    'color.data_table_search_container_hover': colorOf('field_hover_01'), // action/_data-table-action.scss:80-90 .cds--toolbar-search-container-expandable:hover background-color $field-hover
    'control.data_table_cell_padding_inline': '{spacing.spacing_05}', // _data-table.scss:239-243,255-265 th and td padding-inline $spacing-05
    'control.data_table_cell_padding_block_xs': 2, // _data-table.scss:637-640 --xs td padding-block 2px 2px
    'control.data_table_cell_padding_top_sm': 7, // _data-table.scss:679-684 --sm td padding-block 7px 6px; :716-719 --md the same
    'control.data_table_cell_padding_bottom_sm': 6, // _data-table.scss:679-684,716-719 padding-block-end 6px
    'control.data_table_cell_padding_block_xl': '{spacing.spacing_05}', // _data-table.scss:749-752 --xl td padding-block $spacing-05
    'control.data_table_head_padding_block_xs': 2, // _data-table.scss:633-635 --xs .cds--table-header-label padding-block 2px 2px
    'control.data_table_head_padding_block_sm': 7, // _data-table.scss:675-677 --sm and :710-714 --md the label's padding-block 7px 7px
    'control.data_table_head_padding_block_xl': '{spacing.spacing_05}', // _data-table.scss:745-747 --xl the label's padding-block $spacing-05
    'control.data_table_container_padding_top': '{spacing.spacing_01}', // _data-table.scss:32-36 .cds--data-table-container padding-block-start $spacing-01
    'control.data_table_header_padding_top': '{spacing.spacing_05}', // _data-table.scss:88-92 .cds--data-table-header padding-block $spacing-05 $spacing-06
    'control.data_table_header_padding_bottom': '{spacing.spacing_06}', // _data-table.scss:88-92
    'control.data_table_header_padding_inline': '{spacing.spacing_05}', // _data-table.scss:88-92 padding-inline $spacing-05
    'control.data_table_description_max_width': 672, // _data-table.scss:118-120 from breakpoint(lg) max-inline-size 80ch (probe 672 at the 1280 window)
    'control.data_table_description_max_width_md': 420, // _data-table.scss:114-116 from breakpoint(md) max-inline-size 50ch (probe 420 at the 800 window; none at 375)
    'control.data_table_sort_icon_size': 20, // sort/_data-table-sort.scss:172-178,200-208 the arrows' inline-size 20px (TableHeader.js Arrow size 20)
    'control.data_table_sort_icon_gap': '{spacing.spacing_03}', // sort/_data-table-sort.scss:172-178,200-208 margin-inline $spacing-03 $spacing-03
    'control.data_table_sort_icon_top_xl': 13, // sort/_data-table-sort.scss:240-243 --xl the arrows' margin-block-start 13px
    'control.data_table_expand_padding_start': '{spacing.spacing_03}', // expandable/_data-table-expandable.scss:242-246 td/th.cds--table-expand padding 0.5rem, padding-inline-end 0
    'control.data_table_expand_padding_block': '{spacing.spacing_03}', // expandable/_data-table-expandable.scss:242-246 padding 0.5rem (lg)
    'control.data_table_expand_padding_block_sm': 0, // _data-table.scss:491-504 --xs padding 0 0 0 0.5rem, --sm padding 0 and padding-inline-start 0.5rem
    'control.data_table_expand_padding_block_md': '{spacing.spacing_02}', // _data-table.scss:506-511 --md padding 4px 0 4px 8px
    'control.data_table_expand_padding_top_xl': 10, // _data-table.scss:513-517 --xl padding-block 10px 22px
    'control.data_table_expand_padding_bottom_xl': 22, // _data-table.scss:513-517
    'control.data_table_expand_button_padding_inline': '{spacing.spacing_03}', // expandable/_data-table-expandable.scss:259-270 .cds--table-expand__button padding 0 $spacing-03 (the column draws 8 + 8 + 16 + 8 = 40 at every size)
    'control.data_table_expanded_padding_start': 56, // expandable/_data-table-expandable.scss:73-79 the child row's td padding-inline-start 3.5rem
    'control.data_table_expanded_padding_start_selection': 88, // expandable/_data-table-expandable.scss:81-92 under a selection column padding-inline-start 88px
    'control.data_table_expanded_padding_top': '{spacing.spacing_05}', // expandable/_data-table-expandable.scss:103-110 .cds--child-row-inner-container padding-block 1rem, padding-block-end 1.5rem
    'control.data_table_expanded_padding_bottom': '{spacing.spacing_06}', // expandable/_data-table-expandable.scss:103-110
    'control.data_table_skeleton_bar_width': 64, // skeleton/_data-table-skeleton.scss:23-31 th span, td span inline-size 64px
    'control.data_table_skeleton_bar_height': 16, // skeleton/_data-table-skeleton.scss:23-31 block-size 16px; :66-75 the description's
    'control.data_table_skeleton_title_width': 120, // skeleton/_data-table-skeleton.scss:57-64 the title's inline-size 120px
    'control.data_table_skeleton_title_height': 24, // skeleton/_data-table-skeleton.scss:57-64 block-size 24px
    'control.data_table_skeleton_description_width': 160, // skeleton/_data-table-skeleton.scss:66-75 inline-size 160px
    'control.data_table_skeleton_description_gap': '{spacing.spacing_03}', // skeleton/_data-table-skeleton.scss:66-75 margin-block-start $spacing-03
    'control.data_table_checkbox_column': 40, // _data-table.scss:478-483 the checkbox cells' min-inline-size 2.5rem
    'control.data_table_checkbox_padding_start': '{spacing.spacing_05}', // _data-table.scss:478-483 padding-inline 1rem 4px
    'control.data_table_checkbox_padding_end': '{spacing.spacing_02}', // _data-table.scss:478-483
    'control.data_table_checkbox_padding_inline_expand': 6, // expandable/_data-table-expandable.scss:214-221 after the expand cell padding-inline 6px 6px
    'control.data_table_checkbox_padding_block': 3, // _data-table.scss:686-695 --sm and :721-730 --md the checkbox cells' padding-block 3px 3px
    'control.data_table_checkbox_padding_top_xl': 13, // _data-table.scss:519-521 --xl padding-block-start 13px
    'control.data_table_checkbox_label_height': '{spacing.spacing_06}', // _data-table.scss:450-453 .cds--checkbox-label min-block-size $spacing-06
    'control.data_table_checkbox_box_top': '{spacing.spacing_01}', // _data-table.scss:455-457 the box's margin-block-start 2px
    'control.data_table_radio_column': 48, // _data-table.scss:530-532 .cds--table-column-radio inline-size 48px
    'control.data_table_radio_padding_top_xl': '{spacing.spacing_05}', // _data-table.scss:523-525 --xl the radio cells' padding-block-start $spacing-05
    'control.data_table_batch_padding_inline': '{spacing.spacing_05}', // action/_data-table-action.scss:459-470 .cds--batch-summary padding 0 $spacing-05
    'control.data_table_batch_divider_gap': '{spacing.spacing_03}', // action/_data-table-action.scss:480-482 the divider's padding-inline-start $spacing-03
    'control.data_table_batch_action_padding_inline': '{spacing.spacing_05}', // action/_data-table-action.scss:378-383 the actions' padding-inline $spacing-05
    'control.data_table_batch_icon_gap': '{spacing.spacing_03}', // action/_data-table-action.scss:392-396 the icon's margin-inline-start $spacing-03
    'control.data_table_batch_cancel_rule_height': '{spacing.spacing_05}', // action/_data-table-action.scss:436-449 the cancel's ::before block-size $spacing-05, 1px wide, centred (:505-510)
    'type.data_table_head': '{type.heading_compact_01}', // _data-table.scss:132-136 thead type-style('heading-compact-01') (probe 14/18/600/0.16)
    'type.data_table_cell': '{type.body_compact_01}', // _data-table.scss:138-143 tbody type-style('body-compact-01') (probe 14/18/400/0.16)
    'type.data_table_title': '{type.heading03}', // _data-table.scss:103-107 type-style('heading-03') (probe 20/28/400/0)
    'type.data_table_description': '{type.body_compact_01}', // _data-table.scss:109-121 type-style('body-compact-01')
    'type.data_table_batch_label': '{type.body_compact_01}', // action/_data-table-action.scss:476-478 type-style('body-compact-01')
    // v13: the mobile patterns (plan 0162 U12; the mobile upstream 9.0.7 parsed, probes `recipes/probe/{BottomNavigationBar,TopNavigationBar,BottomToolbar,BottomToolbarPrimaryAction,ActionSheet,UiPanel,UiPanelItem,NavigationList,NavigationListItem}.cells.txt`)
    'color.bottom_navigation_bar_container': colorOf('layer_01'), // @carbon/react-native components/BottomNavigationBar/index.tsx:27-35 wrapper backgroundColor layer01; :36-44 an inactive tab's top rule in the same fill
    'color.bottom_navigation_bar_border': colorOf('border_subtle_01'), // @carbon/react-native components/BottomNavigationBar/index.tsx:27-35 wrapper borderTopColor borderSubtle01
    'color.bottom_navigation_bar_indicator': colorOf('border_interactive'), // @carbon/react-native components/BottomNavigationBar/index.tsx:66-68 the active tab's top rule borderInteractive
    'color.bottom_navigation_bar_container_active': colorOf('layer_active_01'), // @carbon/react-native components/BottomNavigationBar/index.tsx:72-79 pressed backgroundColor layerActive01
    'color.bottom_navigation_bar_label': colorOf('icon_secondary'), // @carbon/react-native components/BottomNavigationBar/index.tsx:61 glyph and label iconSecondary
    'color.bottom_navigation_bar_label_active': colorOf('icon_primary'), // @carbon/react-native components/BottomNavigationBar/index.tsx:66-67 active iconPrimary
    'color.bottom_navigation_bar_label_disabled': colorOf('icon_disabled'), // @carbon/react-native components/BottomNavigationBar/index.tsx:64-65 disabled iconDisabled
    'color.top_navigation_bar_container': colorOf('layer_01'), // @carbon/react-native components/TopNavigationBar/index.tsx:81-87 wrapper backgroundColor layer01
    'color.top_navigation_bar_border': colorOf('border_subtle_01'), // @carbon/react-native components/TopNavigationBar/index.tsx:81-87 wrapper borderBottomColor borderSubtle01
    'color.top_navigation_bar_title': colorOf('text_primary'), // @carbon/react-native components/TopNavigationBar/index.tsx:106-108,118-120 the title in Text's own textPrimary (Text/index.tsx:110)
    'color.top_navigation_bar_subtitle': colorOf('text_secondary'), // @carbon/react-native components/TopNavigationBar/index.tsx:109-112,121-123 textSecondary
    'color.top_navigation_bar_item_active': colorOf('background_active'), // @carbon/react-native components/TopNavigationBar/index.tsx:29-30 an active item's backgroundActive
    'color.top_navigation_bar_link': colorOf('link_primary'), // @carbon/react-native components/TopNavigationBar/index.tsx:180,182 Link (Link/index.tsx:87) linkPrimary
    'color.top_navigation_bar_icon': colorOf('icon_primary'), // @carbon/react-native components/TopNavigationBar/index.tsx:25 iconPrimary
    'color.top_navigation_bar_icon_disabled': colorOf('icon_disabled'), // @carbon/react-native components/TopNavigationBar/index.tsx:28 iconDisabled
    'color.bottom_toolbar_container': colorOf('layer_01'), // @carbon/react-native components/BottomToolbar/index.tsx:27-37 wrapper backgroundColor layer01; @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:44-53 the same
    'color.bottom_toolbar_border': colorOf('border_subtle_01'), // @carbon/react-native components/BottomToolbar/index.tsx:27-37 wrapper borderTopColor borderSubtle01
    'color.bottom_toolbar_icon': colorOf('icon_primary'), // @carbon/react-native components/BottomToolbar/index.tsx:53 iconPrimary
    'color.bottom_toolbar_icon_disabled': colorOf('icon_disabled'), // @carbon/react-native components/BottomToolbar/index.tsx:55-57 iconDisabled
    'color.bottom_toolbar_item_active': colorOf('layer_active_01'), // @carbon/react-native components/BottomToolbar/index.tsx:75 the ghost Button's pressed fill (probe #c6c6c6)
    'color.bottom_toolbar_link': colorOf('link_primary'), // @carbon/react-native components/BottomToolbar/index.tsx:75 Link (Link/index.tsx:87) linkPrimary
    'color.bottom_toolbar_primary_action_container': colorOf('button_primary'), // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:58-67 primaryAction backgroundColor buttonPrimary
    'color.bottom_toolbar_primary_action_container_active': colorOf('button_primary_active'), // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:113-115 pressed buttonPrimaryActive
    'color.bottom_toolbar_primary_action_container_disabled': colorOf('layer_active_01'), // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:117-119 disabled buttonDisabled of the mobile themes, #c6c6c6 in g10 and #525252 in g100: the web themes' layer_active_01, not their button_disabled (v13 amendment 1, U13t)
    'color.bottom_toolbar_primary_action_icon': colorOf('text_on_color'), // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:123 the glyph textOnColor
    'color.bottom_toolbar_primary_action_icon_disabled': colorOf('text_on_color_disabled'), // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:123 disabled textOnColorDisabled
    'color.action_sheet_scrim': colorOf('overlay'), // @carbon/react-native components/ActionSheet/index.tsx:206 Overlay (Overlay/index.tsx:23) overlay
    'color.action_sheet_container': colorOf('layer_01'), // @carbon/react-native components/ActionSheet/index.tsx:87-91 wrapper backgroundColor layer01
    'color.action_sheet_border': colorOf('border_subtle_01'), // @carbon/react-native components/ActionSheet/index.tsx:92-98 textArea borderBottomColor borderSubtle01
    'color.action_sheet_title': colorOf('text_primary'), // @carbon/react-native components/ActionSheet/index.tsx:213 the title in Text's own textPrimary
    'color.action_sheet_body': colorOf('text_helper'), // @carbon/react-native components/ActionSheet/index.tsx:102-105 body textHelper
    'color.action_sheet_option': colorOf('text_primary'), // @carbon/react-native components/ActionSheet/index.tsx:143-145,248 an option's text in Text's own textPrimary
    'color.action_sheet_option_active': colorOf('button_secondary_active'), // @carbon/react-native components/ActionSheet/index.tsx:181-183 an option's pressed fill buttonSecondaryActive (the cancel's pressed fill is :185-187)
    'color.action_sheet_option_danger': colorOf('button_danger_primary'), // @carbon/react-native components/ActionSheet/index.tsx:230-232 a danger option's buttonDangerPrimary
    'color.action_sheet_option_danger_label': colorOf('text_primary'), // @carbon/react-native components/ActionSheet/index.tsx:248 a danger option's text keeps Text's own textPrimary (probe #161616)
    'color.action_sheet_divider': colorOf('border_subtle_00'), // @carbon/react-native components/ActionSheet/index.tsx:234-237 a divider option's borderBottomColor borderSubtle00
    'color.action_sheet_icon': colorOf('icon_primary'), // @carbon/react-native components/ActionSheet/index.tsx:224-225 createIcon's own iconPrimary (helpers/index.ts:33)
    'color.action_sheet_cancel_container': colorOf('button_secondary'), // @carbon/react-native components/ActionSheet/index.tsx:117-121 cancelButton backgroundColor buttonSecondary
    'color.action_sheet_cancel_container_active': colorOf('layer_active_01'), // @carbon/react-native components/ActionSheet/index.tsx:185-187 the cancel's pressed fill layerActive01
    'color.action_sheet_cancel_label': colorOf('text_on_color'), // @carbon/react-native components/ActionSheet/index.tsx:122-124 cancelButtonText textOnColor
    'color.ui_panel_scrim': colorOf('overlay'), // @carbon/react-native components/UiPanel/index.tsx:55-64 pressableRight backgroundColor overlay
    'color.ui_panel_container': colorOf('layer_01'), // @carbon/react-native components/UiPanel/index.tsx:65-71 panelWrapper backgroundColor layer01
    'color.ui_panel_border': colorOf('border_subtle_01'), // @carbon/react-native components/UiPanel/index.tsx:65-71 panelWrapper borderTopColor borderSubtle01
    'color.ui_panel_item_label': colorOf('text_secondary'), // @carbon/react-native components/UiPanelItem/index.tsx:79-86 itemColor textSecondary, the text and the glyphs
    'color.ui_panel_item_label_disabled': colorOf('text_disabled'), // @carbon/react-native components/UiPanelItem/index.tsx:81-83 disabled textDisabled
    'color.ui_panel_item_container_active': colorOf('layer_active_01'), // @carbon/react-native components/UiPanelItem/index.tsx:147-149 pressed layerActive01
    'color.ui_panel_item_container_open': colorOf('background_selected'), // @carbon/react-native components/UiPanelItem/index.tsx:93-98 an open item's backgroundSelected
    'color.ui_panel_item_indicator': colorOf('border_interactive'), // @carbon/react-native components/UiPanelItem/index.tsx:116-123 openIndicator borderInteractive
    'color.navigation_list_item_container': colorOf('layer_01'), // @carbon/react-native components/NavigationListItem/index.tsx:11-20 backgroundColor layer01
    'color.navigation_list_item_border': colorOf('border_subtle_01'), // @carbon/react-native components/NavigationListItem/index.tsx:11-20 borderBottomColor borderSubtle01
    'color.navigation_list_item_container_active': colorOf('layer_active_01'), // @carbon/react-native components/NavigationListItem/index.tsx:227-229 pressed layerActive01
    'color.navigation_list_item_label': colorOf('text_primary'), // @carbon/react-native components/NavigationListItem/index.tsx:79-82,104-106 textIconColor textPrimary, the text and the glyphs
    'color.navigation_list_item_label_disabled': colorOf('text_disabled'), // @carbon/react-native components/NavigationListItem/index.tsx:79-82,107-109 disabled textDisabled
    'color.navigation_list_item_subtext': colorOf('text_secondary'), // @carbon/react-native components/NavigationListItem/index.tsx:107-109,133-135 the subtitle and the end text textSecondary
    'color.navigation_list_item_badge': colorOf('button_primary'), // @carbon/react-native components/NavigationListItem/index.tsx:116-124 unreadBadge buttonPrimary
    'color.navigation_list_item_icon': colorOf('text_primary'), // @carbon/react-native components/NavigationListItem/index.tsx:79-82 textIconColor textPrimary
    'control.bottom_navigation_bar_height': 49, // @carbon/react-native components/BottomNavigationBar/index.tsx:27-35 wrapper height 49 (a 48 tab under the 1 rule)
    'control.bottom_navigation_bar_indicator_width': 4, // @carbon/react-native components/BottomNavigationBar/index.tsx:36-44 itemStyle borderTopWidth 4
    'control.bottom_navigation_bar_padding_top': 6, // @carbon/react-native components/BottomNavigationBar/index.tsx:36-44 itemStyle paddingTop 6
    'control.bottom_navigation_bar_padding_inline': 2, // @carbon/react-native components/BottomNavigationBar/index.tsx:36-44 itemStyle paddingLeft and paddingRight 2
    'control.bottom_navigation_bar_icon_size': 20, // @carbon/react-native components/BottomNavigationBar/index.tsx:83 createIcon 20 x 20
    'control.top_navigation_bar_height': 48, // @carbon/react-native components/TopNavigationBar/index.tsx:88-93 headerWrapper minHeight 48
    'control.top_navigation_bar_seat_width': 100, // @carbon/react-native components/TopNavigationBar/index.tsx:94-96,175 headerItemWrapper minWidth 100, and a link seat's (the link stretched to it measures 100)
    'control.top_navigation_bar_seat_width_single': 50, // @carbon/react-native components/TopNavigationBar/index.tsx:171-173 one item a side minWidth 50
    'control.top_navigation_bar_link_padding_block': 13, // @carbon/react-native components/TopNavigationBar/index.tsx:129-140 leftLink and rightLink paddingTop and paddingBottom 13
    'control.top_navigation_bar_link_padding_outer': 16, // @carbon/react-native components/TopNavigationBar/index.tsx:129-140 leftLink paddingLeft, rightLink paddingRight 16
    'control.top_navigation_bar_link_padding_inner': 8, // @carbon/react-native components/TopNavigationBar/index.tsx:129-134 leftLink paddingRight 8
    'control.top_navigation_bar_page_padding_inline': 16, // @carbon/react-native components/TopNavigationBar/index.tsx:113-117 pageTitleWrapper paddingLeft and paddingRight 16
    'control.top_navigation_bar_page_gap': 8, // @carbon/react-native components/TopNavigationBar/index.tsx:113-117 pageTitleWrapper marginBottom 8
    'control.top_navigation_bar_content_padding': 16, // @carbon/react-native components/TopNavigationBar/index.tsx:124-128 additionalContent paddingLeft, paddingRight and paddingBottom 16
    'control.bottom_toolbar_height': 49, // @carbon/react-native components/BottomToolbar/index.tsx:27-37 wrapper height 49
    'control.bottom_toolbar_item_size': 48, // @carbon/react-native components/BottomToolbar/index.tsx:38-40 itemIconStyle width 48; @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:71-73 the same
    'control.bottom_toolbar_icon_size': 20, // @carbon/react-native components/BottomToolbar/index.tsx:75 the ghost Button's 20 glyph
    'control.bottom_toolbar_link_padding': 13, // @carbon/react-native components/BottomToolbar/index.tsx:41-43 linkStyle padding 13; @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:74-76 the same
    'control.bottom_toolbar_primary_action_bar_height': 48, // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:44-53 wrapper height 48
    'control.bottom_toolbar_primary_action_size': 56, // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:58-67 primaryAction width, height and borderRadius 56
    'control.bottom_toolbar_primary_action_raise': 28, // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:58-67 primaryAction marginTop -28
    'control.bottom_toolbar_primary_action_margin': 16, // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:58-67 primaryAction marginLeft and marginRight 16
    'control.bottom_toolbar_primary_action_padding': 16, // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:58-67 primaryAction padding 16
    'control.bottom_toolbar_primary_action_icon_size': 24, // @carbon/react-native components/BottomToolbarPrimaryAction/index.tsx:123 createIcon 24 x 24
    'control.action_sheet_inset': 16, // @carbon/react-native components/ActionSheet/index.tsx:72-77 containerWrapper margin 16 (0 fullBleed)
    'control.action_sheet_max_width': 480, // @carbon/react-native components/ActionSheet/index.tsx:72-77 containerWrapper maxWidth 480
    'control.action_sheet_padding_top': 22, // @carbon/react-native components/ActionSheet/index.tsx:92-98 textArea paddingTop 22
    'control.action_sheet_padding_inline': 16, // @carbon/react-native components/ActionSheet/index.tsx:92-98 textArea padding 16, paddingBottom 0; :112-121 an option's and the cancel's paddingLeft 16
    'control.action_sheet_text_gap': 8, // @carbon/react-native components/ActionSheet/index.tsx:99-105 the last text's marginBottom 8
    'control.action_sheet_option_padding_block': 13, // @carbon/react-native components/ActionSheet/index.tsx:112-121 option and cancelButton padding 13
    'control.action_sheet_icon_size': 20, // @carbon/react-native components/ActionSheet/index.tsx:134-138 iconStyle 20 x 20, paddingTop 1
    'control.ui_panel_top_inset': 48, // @carbon/react-native components/UiPanel/index.tsx:52-54 pressableTop height 48 (the scrim from 49, :55-64)
    'control.ui_panel_end_inset': 48, // @carbon/react-native components/UiPanel/index.tsx:65-71 panelWrapper marginRight 48
    'control.ui_panel_padding_bottom': 48, // @carbon/react-native components/UiPanel/index.tsx:72-74 panelWrapperInner paddingBottom 48
    'control.ui_panel_item_min_height': 48, // @carbon/react-native components/UiPanelItem/index.tsx:93-98,124-128 wrapper and nestedItem minHeight 48
    'control.ui_panel_item_padding_inline': 16, // @carbon/react-native components/UiPanelItem/index.tsx:99-112 primaryText and childText padding 16
    'control.ui_panel_item_padding_block': 13, // @carbon/react-native components/UiPanelItem/index.tsx:99-112 paddingTop and paddingBottom 13
    'control.ui_panel_item_icon_padding': 14, // @carbon/react-native components/UiPanelItem/index.tsx:113-115 icon padding 14
    'control.ui_panel_item_icon_size': 20, // @carbon/react-native components/UiPanelItem/index.tsx:202-205 createIcon 20 x 20
    'control.ui_panel_item_indicator_width': 4, // @carbon/react-native components/UiPanelItem/index.tsx:116-123 openIndicator width 4
    'control.ui_panel_item_nested_padding_icon': 24, // @carbon/react-native components/UiPanelItem/index.tsx:160 a child with a glyph paddingLeft 24
    'control.ui_panel_item_nested_padding': 72, // @carbon/react-native components/UiPanelItem/index.tsx:160 a child without paddingLeft 72
    'control.navigation_list_item_min_height': 48, // @carbon/react-native components/NavigationListItem/index.tsx:11-20 minHeight 48
    'control.navigation_list_item_padding_end': 14, // @carbon/react-native components/NavigationListItem/index.tsx:91-96 pressableStyle paddingRight 14
    'control.navigation_list_item_padding_block': 13, // @carbon/react-native components/NavigationListItem/index.tsx:97-103 contentWrapper paddingTop and paddingBottom 13; the seats' top (:87)
    'control.navigation_list_item_padding_start': 16, // @carbon/react-native components/NavigationListItem/index.tsx:97-103 contentWrapper paddingLeft 16
    'control.navigation_list_item_padding_start_unread': 30, // @carbon/react-native components/NavigationListItem/index.tsx:101 paddingLeft 30 with an unread badge
    'control.navigation_list_item_seat_top_reverse': 29, // @carbon/react-native components/NavigationListItem/index.tsx:87 the seats' top 29 with a subtitle above the text
    'control.navigation_list_item_badge_size': 6, // @carbon/react-native components/NavigationListItem/index.tsx:116-124 unreadBadge width, height and borderRadius 6
    'control.navigation_list_item_badge_start': 17, // @carbon/react-native components/NavigationListItem/index.tsx:116-124 unreadBadge left 17
    'control.navigation_list_item_badge_offset': 9, // @carbon/react-native components/NavigationListItem/index.tsx:116-124 unreadBadge top: the seats' top + 9
    'control.navigation_list_item_end_gap': 8, // @carbon/react-native components/NavigationListItem/index.tsx:125-139 rightIcon, rightText and chevronIcon paddingLeft 8
    'control.navigation_list_item_icon_size': 20, // @carbon/react-native components/NavigationListItem/index.tsx:245-253 createIcon 20 x 20
    'control.navigation_list_item_seat_size': 48, // @carbon/react-native components/NavigationListItem/index.tsx:110-115,140-145 leftIcon and selectableArea width and height 48
    'control.navigation_list_item_icon_padding': 14, // @carbon/react-native components/NavigationListItem/index.tsx:110-115 leftIcon padding 14 (its top the seats' top)
    'type.bottom_navigation_bar_label': '{type.label01}', // @carbon/react-native components/BottomNavigationBar/index.tsx:84 label-01 (probe 12/16/400/0.32)
    'type.bottom_navigation_bar_label_active': { type_set: true, font_size: 12, line_height_px: 16, letter_spacing: 0.32, weight: 600, font_family: 'sans' }, // @carbon/react-native components/BottomNavigationBar/index.tsx:49-51,84 label-01 in SemiBoldFont() when active (probe 12/16/600/0.32)
    'type.top_navigation_bar_title': '{type.heading_compact_02}', // @carbon/react-native components/TopNavigationBar/index.tsx:157 heading-compact-02 (probe 16/22/600/0)
    'type.top_navigation_bar_subtitle': '{type.helper_text_01}', // @carbon/react-native components/TopNavigationBar/index.tsx:158,193 helper-text-01 (probe 12/16/400/0.32)
    'type.top_navigation_bar_page_title': '{type.heading05}', // @carbon/react-native components/TopNavigationBar/index.tsx:118-120,192 heading-05 in RegularFont() (probe 32/40/400/0)
    'type.top_navigation_bar_link': '{type.body_compact_02}', // @carbon/react-native components/TopNavigationBar/index.tsx:180,182 Link's Text body-compact-02 (probe 16/22/400/0)
    'type.bottom_toolbar_link': '{type.body_compact_02}', // @carbon/react-native components/BottomToolbar/index.tsx:75 Link's Text body-compact-02 (probe 16/22/400/0)
    'type.action_sheet_title': '{type.heading_compact_01}', // @carbon/react-native components/ActionSheet/index.tsx:213 heading-compact-01 (probe 14/18/600/0.16)
    'type.action_sheet_body': '{type.helper_text_01}', // @carbon/react-native components/ActionSheet/index.tsx:214 helper-text-01 (probe 12/16/400/0.32)
    'type.action_sheet_option': '{type.body_compact_02}', // @carbon/react-native components/ActionSheet/index.tsx:248,262 Text's own body-compact-02 (probe 16/22/400/0)
    'type.ui_panel_item_label': '{type.heading_compact_02}', // @carbon/react-native components/UiPanelItem/index.tsx:203 heading-compact-02 (probe 16/22/600/0)
    'type.ui_panel_item_nested_label': '{type.body_compact_02}', // @carbon/react-native components/UiPanelItem/index.tsx:179 Text's own body-compact-02 (probe 16/22/400/0)
    'type.navigation_list_item_label': '{type.body_compact_02}', // @carbon/react-native components/NavigationListItem/index.tsx:173 Text's own body-compact-02 (probe 16/22/400/0)
    'type.navigation_list_item_subtext': '{type.helper_text_01}', // @carbon/react-native components/NavigationListItem/index.tsx:176 helper-text-01 (probe 12/16/400/0.32)
    // v13 amendment 1: the M9 gate's wave (plan 0162 U13t; `CONTRACT-REQUESTS.md` `## Queued at U12`)
    'control.navigation_link_pressed_opacity': 0.8, // @carbon/react-native helpers/index.tsx:67-76 pressableFeedbackStyle with no custom style, opacity 0.8 while pressed; Link/index.tsx:110 the links of TopNavigationBar, BottomToolbar and BottomToolbarPrimaryAction
    'motion.ui_panel_fade': 100, // @carbon/react-native components/UiPanel/index.tsx:78-92 Animated.timing opacity duration 100, in and out
    // v11 narrow-screen cells of the form classes (plan 0162 E14; `CONTRACT-REQUESTS.md`, U5's wave)
    'control.breadcrumb_stacked_item_min_height': 0, // breadcrumb/_breadcrumb.scss:25-33 below md the items stack one line each, 18 apart: the base keeps the line; form.compact and form.medium give the target floor
    'control.notification_toast_width_max': 352, // notification/_toast-notification.scss:28-46 inline-size 288px, from breakpoint(max) 22rem
    'control.notification_action_close_clearance': 0, // notification/_actionable-notification.scss:570-615 below md the close is out of flow, 48 square, at the band's top end; the base keeps the action under it, the form classes clear it
    // No elevation
    'shadow.level_00': { shadow: true, layers: [{ x: 0, y: 0, blur: 0, spread: 0, color: NONE }] }
  };

  // Add the button cells of each kind
  for (const kind of Object.keys(FILLED).concat(Object.keys(ON_PAGE))) {
    Object.assign(recipe, buttonCells(kind));
  }

  // Every cell answered, nothing beyond the grid
  const cells = Object.keys(grid).flatMap(function (group) {
    // Return the group's cell names
    return grid[group].map(function (cell) {
      // Return the cell name
      return group + '.' + cell;
    });
  });
  const missing = cells.filter(function (name) {
    // Return whether the cell is missing
    return recipe[name] === undefined;
  });
  const extra = Object.keys(recipe).filter(function (name) {
    // Return whether the recipe key is extra
    return !cells.includes(name);
  });

  // Require an exact match between recipe keys and contract cells
  if (missing.length > 0 || extra.length > 0) {
    throw new Error('grid recipe: missing ' + JSON.stringify(missing) + ', not in the grid ' + JSON.stringify(extra));
  }

  // Return the built recipe
  return recipe;

}
