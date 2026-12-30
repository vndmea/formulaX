/** A compact custom-pack example using the unmodified main italic face for x and y. */
export const customManifest = {
  "schema": 1,
  "version": "demo-custom-1",
  "faces": [
    {
      "id": "sample-italic",
      "fileName": "KaTeX_Main-Italic.woff2",
      "sha256": "97479ca6cce906abc961ecac96faa5f9ca2e61b8e7670d475826bcdee9a7c267",
      "license": "OFL-1.1",
      "family": "DemoItalic",
      "style": "italic",
      "weight": 400,
      "ascent": 0.75,
      "descent": 0.25,
      "glyphs": {
        "120": {
          "advance": 0.464,
          "ink": {
            "left": 0.058,
            "right": 0.513,
            "top": -0.442,
            "bottom": 0.011
          }
        },
        "121": {
          "advance": 0.486,
          "ink": {
            "left": 0.075444444,
            "right": 0.522,
            "top": -0.441,
            "bottom": 0.205
          }
        }
      }
    }
  ],
  "routes": [
    {
      "role": "math-symbol",
      "faces": [
        "sample-italic"
      ]
    }
  ]
} as const;
