// Info: Convert pinned @carbon/icons descriptors into contract icon literals.
// Dev only - imported by scripts/generate.js, not published.
//
// One icon literal per semantic name: { icon: true, viewBox, paths, sizes? }.
// The largest published glyph is the default; the 16, 20 and 24 pixel
// variants, when the set publishes them, go under `sizes` as
// { viewBox, paths } - each in its own coordinate space - so a component
// renders the set's own small glyph instead of a scaled large one.
//
// Conversion rules, applied to every descriptor element:
//   path                       kept as { d } (+ fillRule when declared)
//   path with data-icon-path   dropped - a transparent inner-path helper
//   path with rotate(...)      rotation baked into a straight-segment path
//   circle, rect               converted to an equivalent path
//   anything else              throws - a mapping change, never a silent drop
//
// This file has an identical twin in the default template package; both
// consume the same pinned @carbon/icons metadata.

/* eslint-disable superloom/utils-primitives -- This standalone icon generator has no Lib.Utils in scope. */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const moduleRoot = resolve(here, '..');

const SIZE_VARIANTS = [16, 20, 24];

/********************************************************************
Format a number for path data: at most four decimals, no trailing
zeros, no negative zero.

@param {Number} n - Number

@return {String} - Formatted number
*********************************************************************/
function num (n) {

  // Round to four decimals
  const rounded = Math.round(n * 10000) / 10000;
  // Return the formatted number
  return String(rounded === 0 ? 0 : rounded);
}

/********************************************************************
Bake a `rotate(a cx cy)` transform into a path made of absolute
M, L, H, V and Z commands only.

@param {String} d - Path data
@param {String} transform - SVG transform attribute
@param {String} label - Glyph label for error messages

@return {String} - Rotated path data
*********************************************************************/
function bakeRotate (d, transform, label) {

  // Parse the rotate transform
  const match = transform.match(/^rotate\((-?[0-9.]+) (-?[0-9.]+) (-?[0-9.]+)\)$/);

  // Refuse an unrecognized transform
  if (!match) {
    throw new Error(label + ': unsupported transform ' + transform);
  }

  // Read the angle and the center
  const angle = Number(match[1]) * Math.PI / 180;
  const cx = Number(match[2]);
  const cy = Number(match[3]);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  // z and Z both close the path; every other lowercase letter is a relative command
  const tokens = d.replace(/z/g, 'Z').match(/[MLHVZ]|-?[0-9]*\.?[0-9]+/g);

  // Refuse unsupported path commands
  if (!tokens || /[a-y]|[ACQST]/.test(d)) {
    throw new Error(label + ': transform on a path with curves or relative commands');
  }

  // Walk the path tokens
  const out = [];
  let x = 0;
  let y = 0;
  let i = 0;

  // Rotate each command
  while (i < tokens.length) {
    // Read the command
    const cmd = tokens[i++];

    // Close the path on Z
    if (cmd === 'Z') {
      out.push('Z');
      continue;
    }

    // Read the endpoint for M and L
    if (cmd === 'M' || cmd === 'L') {
      x = Number(tokens[i++]);
      y = Number(tokens[i++]);
    } else if (cmd === 'H') {
      // Read the horizontal end
      x = Number(tokens[i++]);
    } else if (cmd === 'V') {
      // Read the vertical end
      y = Number(tokens[i++]);
    } else {
      throw new Error(label + ': unexpected path token ' + cmd);
    }

    // Rotate the point
    const rx = cx + (x - cx) * cos - (y - cy) * sin;
    const ry = cy + (x - cx) * sin + (y - cy) * cos;
    out.push((cmd === 'M' ? 'M' : 'L') + num(rx) + ' ' + num(ry));
  }
  // Return the rotated path
  return out.join('');
}

/********************************************************************
Convert one descriptor element into a path entry, or null when the
element is a dropped helper.

@param {Object} element - Descriptor element { elem, attrs }
@param {String} label - Glyph label for error messages

@return {Object|null} - { d, fillRule? } or null
*********************************************************************/
function convertElement (element, label) {

  // Read the element attributes
  const attrs = element.attrs || {};

  // Convert a path element
  if (element.elem === 'path') {

    // Drop a helper path
    if (attrs['data-icon-path'] !== undefined || attrs.fill === 'none' || attrs.opacity === '0') {
      return null;
    }

    // Read the path data
    let d = attrs.d;

    // Bake the transform when present
    if (attrs.transform) {
      d = bakeRotate(d, attrs.transform, label);
    }

    // Build the path entry
    const entry = { d: d };

    // Copy the fill rule
    if (attrs['fill-rule']) {
      entry.fillRule = attrs['fill-rule'];
    }
    // Return the path entry
    return entry;
  }

  // Convert a circle element
  if (element.elem === 'circle') {
    // Read the circle geometry
    const cx = Number(attrs.cx);
    const cy = Number(attrs.cy);
    const r = Number(attrs.r);
    // Return the circle path
    return {
      d: 'M' + num(cx - r) + ' ' + num(cy) +
        'a' + num(r) + ' ' + num(r) + ' 0 1 0 ' + num(2 * r) + ' 0' +
        'a' + num(r) + ' ' + num(r) + ' 0 1 0 ' + num(-2 * r) + ' 0z'
    };
  }

  // Convert a rect element
  if (element.elem === 'rect') {

    // Refuse a rounded or transformed rect
    if (attrs.rx !== undefined || attrs.ry !== undefined || attrs.transform !== undefined) {
      throw new Error(label + ': rounded or transformed rect is not supported');
    }

    // Read the rect corner
    const x = Number(attrs.x || 0);
    const y = Number(attrs.y || 0);
    // Return the rect path
    return { d: 'M' + num(x) + ' ' + num(y) + 'h' + num(Number(attrs.width)) + 'v' + num(Number(attrs.height)) + 'h' + num(-Number(attrs.width)) + 'z' };
  }

  // Refuse an unsupported element
  throw new Error(label + ': unsupported element <' + element.elem + '>');
}

/********************************************************************
Convert one descriptor's content into a non-empty path list.

@param {Object} descriptor - Carbon descriptor
@param {String} label - Glyph label for error messages

@return {Array} - Path entries
*********************************************************************/
function convertPaths (descriptor, label) {

  // Collect the converted paths
  const paths = [];

  // Convert each element
  for (const element of descriptor.content) {
    const entry = convertElement(element, label);

    // Keep a visible path
    if (entry) {
      paths.push(entry);
    }
  }

  // Refuse an empty path list
  if (paths.length === 0) {
    throw new Error(label + ': no visible path survived conversion');
  }
  // Return the path list
  return paths;
}

/********************************************************************
Build every icon literal named by the map from the pinned package.

@param {Object} map - Semantic name -> Carbon glyph name
@param {Object} [options] - { packageRoot } override for tests

@return {Object} - { version, tokens: { 'icon.<name>': literal } }
*********************************************************************/
export default function buildCarbonIcons (map, options) {

  // Read the pinned package
  const packageRoot = (options && options.packageRoot) || resolve(moduleRoot, 'node_modules', '@carbon', 'icons');
  const pkg = JSON.parse(readFileSync(resolve(packageRoot, 'package.json'), 'utf8'));
  const metadata = JSON.parse(readFileSync(resolve(packageRoot, 'metadata.json'), 'utf8'));

  // Index the glyphs by name
  const byName = new Map();

  // Collect each glyph
  for (const icon of metadata.icons) {
    byName.set(icon.name, icon);
  }

  // Build the token map
  const tokens = {};

  // Convert each mapped icon
  for (const name of Object.keys(map)) {
    // Read the mapped glyph
    const glyph = map[name];
    const icon = byName.get(glyph);

    // Refuse an unknown glyph
    if (!icon) {
      throw new Error('icon.' + name + ': Carbon glyph ' + glyph + ' is not in @carbon/icons@' + pkg.version);
    }

    // Outputs by pixel width; the largest is the default glyph
    const outputs = [];

    // Collect the outputs
    for (const o of icon.output) {
      outputs.push({ width: Number(o.descriptor.attrs.width), descriptor: o.descriptor });
    }

    // Sort largest first
    outputs.sort(function (a, b) {
      // Return descending width order
      return b.width - a.width;
    });
    const largest = outputs[0];

    // Build the icon literal
    const literal = {
      icon: true,
      viewBox: largest.descriptor.attrs.viewBox,
      paths: convertPaths(largest.descriptor, 'icon.' + name + '@' + largest.width)
    };
    const sizes = {};

    // Build each size variant
    for (const o of outputs) {

      // Keep a supported variant size
      if (o.width !== largest.width && SIZE_VARIANTS.indexOf(o.width) !== -1) {
        sizes[String(o.width)] = {
          viewBox: o.descriptor.attrs.viewBox,
          paths: convertPaths(o.descriptor, 'icon.' + name + '@' + o.width)
        };
      }
    }

    // Attach the variants
    if (Object.keys(sizes).length > 0) {
      literal.sizes = sizes;
    }

    // Record the icon token
    tokens['icon.' + name] = literal;
  }

  // Return the icon tokens
  return { version: pkg.version, tokens: tokens };
}
