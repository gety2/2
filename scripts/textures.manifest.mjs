// Single source of truth for texture sources, licences and processing.
// Used by fetch-textures.mjs, convert-textures.mjs and to generate LICENSES.md.

const SSS = 'https://www.solarsystemscope.com/textures/download/';
const USGS = 'https://planetarymaps.usgs.gov/mosaic/';
const SVS = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/';

const SSS_LIC = {
  author: 'Solar System Scope (INOVE)',
  license: 'CC BY 4.0',
  page: 'https://www.solarsystemscope.com/textures/',
};
const USGS_LIC = (mission) => ({
  author: `NASA / JPL / USGS Astrogeology Science Center (${mission})`,
  license: 'Public domain (U.S. Government work)',
  page: 'https://astrogeology.usgs.gov/search',
});

/**
 * kind:
 *  - color : sRGB colour equirectangular map
 *  - data  : linear data map (mask) — stored as greyscale
 *  - rings : radial strip with alpha (kept as PNG-like RGBA WebP)
 *  - sky   : HDR EXR panorama (tone-mapped during conversion)
 * maxK: largest output tier (1,2,4,8 → 1024..8192 px wide)
 * colorize: optional palette for greyscale mosaics (dark → bright), sRGB 0..255
 * fill: fill no-data (pure black) regions procedurally with this palette
 */
export const TEXTURES = [
  { id: 'sun', url: SSS + '8k_sun.jpg', kind: 'color', maxK: 4, ...SSS_LIC },
  { id: 'mercury', url: SSS + '8k_mercury.jpg', kind: 'color', maxK: 8, ...SSS_LIC },
  { id: 'venus', url: SSS + '4k_venus_atmosphere.jpg', kind: 'color', maxK: 4, ...SSS_LIC },
  { id: 'earth_day', url: SSS + '8k_earth_daymap.jpg', kind: 'color', maxK: 8, ...SSS_LIC,
    note: 'Based on NASA Blue Marble imagery' },
  { id: 'earth_night', url: SSS + '8k_earth_nightmap.jpg', kind: 'color', maxK: 8, ...SSS_LIC,
    note: 'Based on NASA Black Marble / Earth at Night imagery' },
  { id: 'earth_clouds', url: SSS + '8k_earth_clouds.jpg', kind: 'data', maxK: 8, ...SSS_LIC },
  { id: 'earth_specular', url: SSS + '8k_earth_specular_map.tif', kind: 'data', maxK: 4, ...SSS_LIC },
  { id: 'moon', url: SSS + '8k_moon.jpg', kind: 'color', maxK: 8, ...SSS_LIC,
    note: 'Based on NASA LRO / USGS imagery' },
  { id: 'mars', url: SSS + '8k_mars.jpg', kind: 'color', maxK: 8, ...SSS_LIC },
  { id: 'jupiter', url: SSS + '8k_jupiter.jpg', kind: 'color', maxK: 4, ...SSS_LIC },
  { id: 'saturn', url: SSS + '8k_saturn.jpg', kind: 'color', maxK: 4, ...SSS_LIC },
  { id: 'saturn_rings', url: SSS + '8k_saturn_ring_alpha.png', kind: 'rings', maxK: 4, ...SSS_LIC },
  { id: 'uranus', url: SSS + '2k_uranus.jpg', kind: 'color', maxK: 2, ...SSS_LIC },
  { id: 'neptune', url: SSS + '2k_neptune.jpg', kind: 'color', maxK: 2, ...SSS_LIC },

  { id: 'io', url: USGS + 'Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('Galileo SSI + Voyager colour merge, 1 km/px'), fill: [[70, 60, 25], [200, 185, 95]] },
  { id: 'europa', url: USGS + 'Europa_Voyager_GalileoSSI_global_mosaic_500m.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('Voyager + Galileo SSI, 500 m/px'),
    colorize: [[86, 62, 44], [170, 140, 110], [226, 214, 196], [246, 242, 236]], fill: true },
  { id: 'ganymede', url: USGS + 'Ganymede_Voyager_GalileoSSI_global_mosaic_1km.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('Voyager + Galileo SSI, 1 km/px'),
    colorize: [[52, 46, 40], [112, 100, 88], [172, 162, 150], [222, 218, 212]], fill: true },
  { id: 'callisto', url: USGS + 'Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('Voyager + Galileo SSI, 1 km/px'),
    colorize: [[34, 28, 22], [84, 72, 58], [150, 136, 118], [230, 226, 218]], fill: true },
  { id: 'titan', url: USGS + 'Titan_ISS_P19658_Mosaic_Global_4km.tif', kind: 'color', maxK: 2,
    ...USGS_LIC('Cassini ISS, 4 km/px'),
    colorize: [[70, 42, 14], [150, 98, 40], [214, 160, 82], [240, 206, 140]], fill: true },
  { id: 'triton', url: USGS + 'Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('Voyager 2 colour mosaic, 600 m/px'), fill: [[120, 110, 104], [222, 206, 196]],
    recolor: { palette: [[78, 66, 62], [150, 128, 120], [214, 196, 186], [246, 238, 232]], keep: 0.25 } },
  { id: 'pluto', url: USGS + 'Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('New Horizons LORRI/MVIC, 300 m/px'),
    colorize: [[46, 26, 16], [122, 80, 52], [206, 170, 132], [246, 236, 222]], fill: true },
  { id: 'charon', url: USGS + 'Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif', kind: 'color', maxK: 4,
    ...USGS_LIC('New Horizons LORRI/MVIC, 300 m/px'),
    colorize: [[40, 38, 38], [104, 100, 98], [170, 166, 162], [226, 222, 218]], fill: true, redCap: true },

  { id: 'sky', url: SVS + 'starmap_2020_8k.exr', kind: 'sky', maxK: 8,
    author: 'NASA/Goddard Space Flight Center Scientific Visualization Studio (Deep Star Maps 2020)',
    license: 'Public domain (NASA); Gaia DR2: ESA/Gaia/DPAC (CC BY-SA 3.0 IGO), Hipparcos/Tycho-2: ESA',
    page: 'https://svs.gsfc.nasa.gov/4851' },
  // Fallback if the EXR cannot be fetched/decoded.
  { id: 'sky_sss', url: SSS + '8k_stars_milky_way.jpg', kind: 'color', maxK: 8, optional: true, ...SSS_LIC },
];

export const TIERS = [1, 2, 4, 8];
