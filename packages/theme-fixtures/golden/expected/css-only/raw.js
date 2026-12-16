// The raw theme this package was built from, so an app can `extends` it (ADR 0010 decision 12).
export default {
  "format": 2,
  "modes": {
    "theme": {
      "values": [
        "light",
        "dark"
      ],
      "bind": {
        "dark": "(prefers-color-scheme: dark)"
      },
      "scheme": {
        "light": "light",
        "dark": "dark"
      }
    },
    "tone": [
      "accent",
      "neutral",
      "danger"
    ],
    "size": {
      "values": [
        "sm",
        "md",
        "lg"
      ],
      "default": "md"
    }
  },
  "colors": {
    "neutral": {
      "base": "oklch(51% 0.010 295)",
      "ladder": {
        "curve": "linear",
        "labels": [
          50,
          100,
          200,
          300,
          400,
          500,
          600,
          700,
          800,
          900
        ],
        "at": {
          "50": {
            "l": 96.5,
            "c": 0.9
          },
          "100": {
            "l": 91.5,
            "c": 0.9
          },
          "200": {
            "l": 83.5,
            "c": 0.9
          },
          "300": {
            "l": 73.5,
            "c": 0.9
          },
          "700": {
            "l": 33,
            "c": 1
          },
          "750": {
            "l": 28.5,
            "c": 1
          },
          "800": {
            "l": 24,
            "c": 1
          },
          "900": {
            "l": 15,
            "c": 1
          }
        }
      },
      "ink-6": {
        "ref": "colors.neutral.900",
        "modifiers": [
          {
            "alpha": 0.06
          }
        ]
      },
      "ink-10": {
        "ref": "colors.neutral.900",
        "modifiers": [
          {
            "alpha": 0.1
          }
        ]
      }
    },
    "violet": {
      "base": "oklch(56% 0.21 295)",
      "ladder": {
        "curve": "linear",
        "labels": [
          50,
          100,
          200,
          300,
          400,
          500,
          600,
          700,
          800,
          900
        ],
        "at": {
          "50": {
            "l": 96.5,
            "c": 0.38
          },
          "100": {
            "l": 91.5,
            "c": 0.62
          },
          "200": {
            "l": 83.5,
            "c": 0.88
          },
          "300": {
            "l": 73.5,
            "c": 1
          },
          "700": {
            "l": 33,
            "c": 0.95
          },
          "750": {
            "l": 28.5,
            "c": 0.9
          },
          "800": {
            "l": 24,
            "c": 0.85
          },
          "900": {
            "l": 15,
            "c": 0.7
          }
        }
      }
    },
    "blue": {
      "base": "oklch(62% 0.18 245)",
      "ladder": true
    },
    "red": {
      "base": "oklch(60% 0.205 28)",
      "ladder": true
    },
    "white": "#ffffff",
    "accent": {
      "base": "{colors.violet.400}",
      "hover": "{colors.violet.300}",
      "pressed": "{colors.violet.200}",
      "subtle": "{colors.violet.100}",
      "subtle-hover": "{colors.violet.200}",
      "subtle-pressed": "{colors.violet.300}",
      "text": "{colors.violet.700}",
      "on": {
        "ref": "colors.accent",
        "modifiers": [
          {
            "contrast": [
              "{colors.white}",
              "{colors.neutral.900}"
            ]
          }
        ]
      },
      "modes": {
        "theme": {
          "dark": {
            "subtle": "{colors.violet.700}",
            "subtle-hover": "{colors.violet.600}",
            "subtle-pressed": "{colors.violet.500}",
            "text": "{colors.violet.200}"
          }
        }
      }
    },
    "danger": {
      "base": "{colors.red.400}",
      "hover": "{colors.red.300}",
      "pressed": "{colors.red.200}",
      "subtle": "{colors.red.100}",
      "subtle-hover": "{colors.red.200}",
      "subtle-pressed": "{colors.red.300}",
      "text": "{colors.red.700}",
      "on": {
        "ref": "colors.danger",
        "modifiers": [
          {
            "contrast": [
              "{colors.white}",
              "{colors.neutral.900}"
            ]
          }
        ]
      },
      "modes": {
        "theme": {
          "dark": {
            "subtle": "{colors.red.700}",
            "subtle-hover": "{colors.red.600}",
            "subtle-pressed": "{colors.red.500}",
            "text": "{colors.red.200}"
          }
        }
      }
    },
    "surface": {
      "base": "{colors.neutral.50}",
      "raised": "{colors.white}",
      "inverse": "{colors.neutral.800}",
      "inverse-hover": "{colors.neutral.700}",
      "inverse-pressed": "{colors.neutral.600}",
      "modes": {
        "theme": {
          "dark": {
            "base": "{colors.neutral.900}",
            "raised": "{colors.neutral.800}",
            "inverse": "{colors.neutral.50}",
            "inverse-hover": "{colors.neutral.100}",
            "inverse-pressed": "{colors.neutral.200}"
          }
        }
      }
    },
    "text": {
      "base": "{colors.neutral.900}",
      "secondary": "{colors.neutral.600}",
      "modes": {
        "theme": {
          "dark": {
            "base": "{colors.neutral.50}",
            "secondary": "{colors.neutral.200}"
          }
        }
      }
    },
    "border": {
      "base": "{colors.neutral.200}",
      "modes": {
        "theme": {
          "dark": "{colors.neutral.700}"
        }
      }
    },
    "focus": {
      "base": "{colors.accent}",
      "modes": {
        "theme": {
          "dark": "{colors.accent.hover}"
        }
      }
    },
    "tone": {
      "base": "{colors.accent}",
      "fill-hover": "{colors.accent.hover}",
      "fill-pressed": "{colors.accent.pressed}",
      "on-fill": "{colors.accent.on}",
      "tint": "{colors.accent.subtle}",
      "tint-hover": "{colors.accent.subtle-hover}",
      "tint-pressed": "{colors.accent.subtle-pressed}",
      "text": "{colors.accent.text}",
      "line": "{colors.accent}",
      "modes": {
        "tone": {
          "neutral": {
            "base": "{colors.surface.inverse}",
            "fill-hover": "{colors.surface.inverse-hover}",
            "fill-pressed": "{colors.surface.inverse-pressed}",
            "on-fill": "{colors.surface}",
            "tint": "{colors.surface.raised}",
            "tint-hover": "{colors.neutral.100}",
            "tint-pressed": "{colors.neutral.200}",
            "text": "{colors.text}",
            "line": "{colors.border}"
          },
          "danger": {
            "base": "{colors.danger}",
            "fill-hover": "{colors.danger.hover}",
            "fill-pressed": "{colors.danger.pressed}",
            "on-fill": "{colors.danger.on}",
            "tint": "{colors.danger.subtle}",
            "tint-hover": "{colors.danger.subtle-hover}",
            "tint-pressed": "{colors.danger.subtle-pressed}",
            "text": "{colors.danger.text}",
            "line": "{colors.danger}"
          }
        }
      }
    }
  },
  "typography": {
    "fontFamily": {
      "base": "Inter, ui-sans-serif, system-ui, sans-serif",
      "mono": "'JetBrains Mono', ui-monospace, monospace"
    },
    "fontWeight": {
      "base": 400,
      "medium": 500,
      "semibold": 600
    },
    "lineHeight": {
      "base": 1.5,
      "snug": 1.25
    },
    "fontSize": {
      "unit": "rem",
      "base": 16,
      "scale": "major-third",
      "control": {
        "base": "{typography.fontSize.md}",
        "modes": {
          "size": {
            "sm": "{typography.fontSize.sm}"
          }
        }
      }
    },
    "mixins": {
      "control": {
        "css": {
          "fontFamily": "{typography.fontFamily}",
          "fontSize": "{typography.fontSize.control}",
          "fontWeight": "{typography.fontWeight.medium}",
          "lineHeight": "{typography.lineHeight.snug}"
        }
      }
    }
  },
  "layout": {
    "spacing": {
      "base": 4,
      "scale": {
        "2xs": 1,
        "xs": 2,
        "sm": 3,
        "md": 4,
        "lg": 6,
        "xl": 8,
        "2xl": 12
      },
      "control-x": {
        "base": "{layout.spacing.md}",
        "modes": {
          "size": {
            "sm": "{layout.spacing.sm}",
            "lg": "{layout.spacing.lg}"
          }
        }
      },
      "control-y": {
        "base": "{layout.spacing.xs}",
        "modes": {
          "size": {
            "lg": "{layout.spacing.sm}"
          }
        }
      },
      "control-gap": "{layout.spacing.xs}"
    },
    "sizes": {
      "base": 20,
      "control-sm": 32,
      "control-md": 40,
      "control-lg": 48,
      "control": {
        "base": "{layout.sizes.control-md}",
        "modes": {
          "size": {
            "sm": "{layout.sizes.control-sm}",
            "lg": "{layout.sizes.control-lg}"
          }
        }
      }
    }
  },
  "borders": {
    "radius": {
      "base": 8,
      "sm": 4,
      "md": 8,
      "lg": 12,
      "full": 9999,
      "control": {
        "base": "{borders.radius.md}",
        "modes": {
          "size": {
            "sm": "{borders.radius.sm}"
          }
        }
      }
    },
    "width": {
      "base": 1,
      "thin": 1,
      "thick": 2
    }
  },
  "effects": {
    "opacity": {
      "base": 1,
      "disabled": 0.45
    },
    "shadow": {
      "base": {
        "offsetX": 0,
        "offsetY": 4,
        "blur": 8,
        "spread": -2,
        "color": "{colors.neutral.ink-10}"
      },
      "sm": [
        {
          "offsetX": 0,
          "offsetY": 1,
          "blur": 2,
          "spread": 0,
          "color": "{colors.neutral.ink-6}"
        },
        {
          "offsetX": 0,
          "offsetY": 1,
          "blur": 3,
          "spread": 0,
          "color": "{colors.neutral.ink-10}"
        }
      ],
      "focus": {
        "offsetX": 0,
        "offsetY": 0,
        "blur": 0,
        "spread": 3,
        "color": "{colors.focus}"
      }
    }
  },
  "animation": {
    "duration": {
      "base": 200,
      "fast": 100
    },
    "easing": {
      "base": "cubic-bezier(0.2, 0, 0, 1)"
    }
  },
  "components": {
    "button": {
      "$description": "Diffract's button: three kinds, a group position, a leading icon.",
      "axes": {
        "kind": {
          "solid": {},
          "soft": {
            "css": {
              "background": "{colors.tone.tint}",
              "color": "{colors.tone.text}"
            },
            "hover": {
              "css": {
                "background": "{colors.tone.tint-hover}"
              }
            },
            "active": {
              "css": {
                "background": "{colors.tone.tint-pressed}"
              }
            },
            "pressed": {
              "css": {
                "background": "{colors.tone}",
                "color": "{colors.tone.on-fill}"
              }
            }
          },
          "outline": {
            "css": {
              "background": "transparent",
              "borderColor": "{colors.tone.line}",
              "color": "{colors.tone.text}"
            },
            "hover": {
              "css": {
                "background": "{colors.tone.tint}"
              }
            },
            "active": {
              "css": {
                "background": "{colors.tone.tint-hover}"
              }
            },
            "pressed": {
              "css": {
                "background": "{colors.tone.tint-pressed}"
              }
            }
          }
        },
        "position": {
          "none": {},
          "first": {
            "css": {
              "borderStartEndRadius": 0,
              "borderEndEndRadius": 0
            }
          },
          "middle": {
            "css": {
              "borderRadius": 0,
              "marginInlineStart": {
                "join": [
                  "calc(-1 * ",
                  "{borders.width.thin}",
                  ")"
                ]
              }
            }
          },
          "last": {
            "css": {
              "borderStartStartRadius": 0,
              "borderEndStartRadius": 0,
              "marginInlineStart": {
                "join": [
                  "calc(-1 * ",
                  "{borders.width.thin}",
                  ")"
                ]
              }
            }
          }
        }
      },
      "parts": {
        "root": {
          "element": "button",
          "use": [
            "typography.mixins.control"
          ],
          "css": {
            "display": "inline-flex",
            "alignItems": "center",
            "justifyContent": "center",
            "gap": "{layout.spacing.control-gap}",
            "height": "{layout.sizes.control}",
            "boxSizing": "border-box",
            "position": "relative",
            "paddingInline": "{layout.spacing.control-x}",
            "borderRadius": "{borders.radius.control}",
            "borderWidth": "{borders.width.thin}",
            "borderStyle": "solid",
            "borderColor": "transparent",
            "background": "{colors.tone}",
            "color": "{colors.tone.on-fill}",
            "cursor": "pointer",
            "userSelect": "none",
            "whiteSpace": "nowrap",
            "textDecoration": "none",
            "transitionProperty": "background-color, color, box-shadow",
            "transitionDuration": "{animation.duration.fast}",
            "transitionTimingFunction": "{animation.easing}"
          },
          "hover": {
            "css": {
              "background": "{colors.tone.fill-hover}"
            }
          },
          "active": {
            "css": {
              "background": "{colors.tone.fill-pressed}"
            }
          },
          "focusVisible": {
            "css": {
              "outline": "none",
              "boxShadow": "{effects.shadow.focus}",
              "zIndex": 1
            }
          },
          "disabled": {
            "css": {
              "opacity": "{effects.opacity.disabled}",
              "cursor": "not-allowed"
            }
          },
          "pressed": {
            "css": {
              "background": "{colors.tone.fill-pressed}"
            }
          },
          "when": [
            {
              "if": {
                "env": "reduced-motion"
              },
              "css": {
                "transitionDuration": "0ms"
              }
            }
          ]
        },
        "icon": {
          "element": "span",
          "css": {
            "display": "inline-flex",
            "flexShrink": 0,
            "width": "1em",
            "height": "1em",
            "transitionProperty": "transform",
            "transitionDuration": "{animation.duration.fast}",
            "transitionTimingFunction": "{animation.easing}"
          },
          "when": [
            {
              "if": {
                "within": {
                  "part": "root",
                  "state": "hover"
                }
              },
              "css": {
                "transform": "translateX(2px)"
              }
            },
            {
              "if": {
                "env": "reduced-motion"
              },
              "css": {
                "transitionDuration": "0ms"
              }
            }
          ]
        }
      }
    }
  },
  "globals": {
    "reset": "reset",
    "themeSurface": {
      "color": "{colors.text}",
      "background": "{colors.surface}"
    },
    "elements": {
      "body": {
        "css": {
          "margin": 0,
          "fontFamily": "{typography.fontFamily}",
          "lineHeight": "{typography.lineHeight}"
        }
      }
    }
  }
};
