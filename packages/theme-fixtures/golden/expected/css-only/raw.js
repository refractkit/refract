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
        "curve": "oklch-default",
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
      "variants": {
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
      }
    },
    "violet": {
      "base": "oklch(56% 0.21 295)",
      "ladder": {
        "curve": "oklch-default",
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
      "base": {
        "ref": "colors.violet.400"
      },
      "variants": {
        "hover": {
          "ref": "colors.violet.300"
        },
        "pressed": {
          "ref": "colors.violet.200"
        },
        "subtle": {
          "base": {
            "ref": "colors.violet.100"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.violet.700"
              }
            }
          }
        },
        "subtle-hover": {
          "base": {
            "ref": "colors.violet.200"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.violet.600"
              }
            }
          }
        },
        "subtle-pressed": {
          "base": {
            "ref": "colors.violet.300"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.violet.500"
              }
            }
          }
        },
        "text": {
          "base": {
            "ref": "colors.violet.700"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.violet.200"
              }
            }
          }
        },
        "on": {
          "ref": "colors.accent",
          "modifiers": [
            {
              "contrast": [
                {
                  "ref": "colors.white"
                },
                {
                  "ref": "colors.neutral.900"
                }
              ]
            }
          ]
        }
      }
    },
    "danger": {
      "base": {
        "ref": "colors.red.400"
      },
      "variants": {
        "hover": {
          "ref": "colors.red.300"
        },
        "pressed": {
          "ref": "colors.red.200"
        },
        "subtle": {
          "base": {
            "ref": "colors.red.100"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.red.700"
              }
            }
          }
        },
        "subtle-hover": {
          "base": {
            "ref": "colors.red.200"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.red.600"
              }
            }
          }
        },
        "subtle-pressed": {
          "base": {
            "ref": "colors.red.300"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.red.500"
              }
            }
          }
        },
        "text": {
          "base": {
            "ref": "colors.red.700"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.red.200"
              }
            }
          }
        },
        "on": {
          "ref": "colors.danger",
          "modifiers": [
            {
              "contrast": [
                {
                  "ref": "colors.white"
                },
                {
                  "ref": "colors.neutral.900"
                }
              ]
            }
          ]
        }
      }
    },
    "surface": {
      "base": {
        "ref": "colors.neutral.50"
      },
      "modes": {
        "theme": {
          "dark": {
            "ref": "colors.neutral.900"
          }
        }
      },
      "variants": {
        "raised": {
          "base": {
            "ref": "colors.white"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.neutral.800"
              }
            }
          }
        },
        "inverse": {
          "base": {
            "ref": "colors.neutral.800"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.neutral.50"
              }
            }
          }
        },
        "inverse-hover": {
          "base": {
            "ref": "colors.neutral.700"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.neutral.100"
              }
            }
          }
        },
        "inverse-pressed": {
          "base": {
            "ref": "colors.neutral.600"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.neutral.200"
              }
            }
          }
        }
      }
    },
    "text": {
      "base": {
        "ref": "colors.neutral.900"
      },
      "modes": {
        "theme": {
          "dark": {
            "ref": "colors.neutral.50"
          }
        }
      },
      "variants": {
        "secondary": {
          "base": {
            "ref": "colors.neutral.600"
          },
          "modes": {
            "theme": {
              "dark": {
                "ref": "colors.neutral.200"
              }
            }
          }
        }
      }
    },
    "border": {
      "base": {
        "ref": "colors.neutral.200"
      },
      "modes": {
        "theme": {
          "dark": {
            "ref": "colors.neutral.700"
          }
        }
      }
    },
    "focus": {
      "base": {
        "ref": "colors.accent"
      },
      "modes": {
        "theme": {
          "dark": {
            "ref": "colors.accent.hover"
          }
        }
      }
    },
    "tone": {
      "base": {
        "ref": "colors.accent"
      },
      "modes": {
        "tone": {
          "neutral": {
            "ref": "colors.surface.inverse"
          },
          "danger": {
            "ref": "colors.danger"
          }
        }
      },
      "variants": {
        "fill-hover": {
          "base": {
            "ref": "colors.accent.hover"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.surface.inverse-hover"
              },
              "danger": {
                "ref": "colors.danger.hover"
              }
            }
          }
        },
        "fill-pressed": {
          "base": {
            "ref": "colors.accent.pressed"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.surface.inverse-pressed"
              },
              "danger": {
                "ref": "colors.danger.pressed"
              }
            }
          }
        },
        "on-fill": {
          "base": {
            "ref": "colors.accent.on"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.surface"
              },
              "danger": {
                "ref": "colors.danger.on"
              }
            }
          }
        },
        "tint": {
          "base": {
            "ref": "colors.accent.subtle"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.surface.raised"
              },
              "danger": {
                "ref": "colors.danger.subtle"
              }
            }
          }
        },
        "tint-hover": {
          "base": {
            "ref": "colors.accent.subtle-hover"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.neutral.100"
              },
              "danger": {
                "ref": "colors.danger.subtle-hover"
              }
            }
          }
        },
        "tint-pressed": {
          "base": {
            "ref": "colors.accent.subtle-pressed"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.neutral.200"
              },
              "danger": {
                "ref": "colors.danger.subtle-pressed"
              }
            }
          }
        },
        "text": {
          "base": {
            "ref": "colors.accent.text"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.text"
              },
              "danger": {
                "ref": "colors.danger.text"
              }
            }
          }
        },
        "line": {
          "base": {
            "ref": "colors.accent"
          },
          "modes": {
            "tone": {
              "neutral": {
                "ref": "colors.border"
              },
              "danger": {
                "ref": "colors.danger"
              }
            }
          }
        }
      }
    }
  },
  "typography": {
    "fontFamily": {
      "base": "Inter, ui-sans-serif, system-ui, sans-serif",
      "variants": {
        "mono": "'JetBrains Mono', ui-monospace, monospace"
      }
    },
    "fontWeight": {
      "base": 400,
      "variants": {
        "medium": 500,
        "semibold": 600
      }
    },
    "lineHeight": {
      "base": 1.5,
      "variants": {
        "snug": 1.25
      }
    },
    "fontSize": {
      "unit": "rem",
      "rootSize": 16,
      "base": 16,
      "scale": {
        "curve": "modular",
        "ratio": "major-third",
        "steps": [
          "xs",
          "sm",
          "md",
          "lg",
          "xl",
          "2xl"
        ],
        "anchor": "md",
        "precision": 0
      },
      "variants": {
        "control": {
          "base": {
            "ref": "typography.fontSize.md"
          },
          "modes": {
            "size": {
              "sm": {
                "ref": "typography.fontSize.sm"
              }
            }
          }
        }
      }
    },
    "mixins": {
      "control": {
        "css": {
          "fontFamily": {
            "ref": "typography.fontFamily"
          },
          "fontSize": {
            "ref": "typography.fontSize.control"
          },
          "fontWeight": {
            "ref": "typography.fontWeight.medium"
          },
          "lineHeight": {
            "ref": "typography.lineHeight.snug"
          }
        }
      }
    }
  },
  "layout": {
    "spacing": {
      "base": 4,
      "scale": {
        "curve": "multiples",
        "factors": {
          "2xs": 1,
          "xs": 2,
          "sm": 3,
          "md": 4,
          "lg": 6,
          "xl": 8,
          "2xl": 12
        }
      },
      "variants": {
        "control-x": {
          "base": {
            "ref": "layout.spacing.md"
          },
          "modes": {
            "size": {
              "sm": {
                "ref": "layout.spacing.sm"
              },
              "lg": {
                "ref": "layout.spacing.lg"
              }
            }
          }
        },
        "control-y": {
          "base": {
            "ref": "layout.spacing.xs"
          },
          "modes": {
            "size": {
              "lg": {
                "ref": "layout.spacing.sm"
              }
            }
          }
        },
        "control-gap": {
          "ref": "layout.spacing.xs"
        }
      }
    },
    "sizes": {
      "base": 20,
      "variants": {
        "control-sm": 32,
        "control-md": 40,
        "control-lg": 48,
        "control": {
          "base": {
            "ref": "layout.sizes.control-md"
          },
          "modes": {
            "size": {
              "sm": {
                "ref": "layout.sizes.control-sm"
              },
              "lg": {
                "ref": "layout.sizes.control-lg"
              }
            }
          }
        }
      }
    }
  },
  "borders": {
    "radius": {
      "base": 8,
      "variants": {
        "sm": 4,
        "md": 8,
        "lg": 12,
        "full": 9999,
        "control": {
          "base": {
            "ref": "borders.radius.md"
          },
          "modes": {
            "size": {
              "sm": {
                "ref": "borders.radius.sm"
              }
            }
          }
        }
      }
    },
    "width": {
      "base": 1,
      "variants": {
        "thin": 1,
        "thick": 2
      }
    }
  },
  "effects": {
    "opacity": {
      "base": 1,
      "variants": {
        "disabled": 0.45
      }
    },
    "shadow": {
      "base": {
        "offsetX": 0,
        "offsetY": 4,
        "blur": 8,
        "spread": -2,
        "color": {
          "ref": "colors.neutral.ink-10"
        }
      },
      "variants": {
        "sm": [
          {
            "offsetX": 0,
            "offsetY": 1,
            "blur": 2,
            "spread": 0,
            "color": {
              "ref": "colors.neutral.ink-6"
            }
          },
          {
            "offsetX": 0,
            "offsetY": 1,
            "blur": 3,
            "spread": 0,
            "color": {
              "ref": "colors.neutral.ink-10"
            }
          }
        ],
        "focus": {
          "offsetX": 0,
          "offsetY": 0,
          "blur": 0,
          "spread": 3,
          "color": {
            "ref": "colors.focus"
          }
        }
      }
    }
  },
  "animation": {
    "duration": {
      "base": 200,
      "variants": {
        "fast": 100
      }
    },
    "easing": {
      "base": "cubic-bezier(0.2, 0, 0, 1)"
    }
  },
  "components": {
    "button": {
      "$description": "Diffract's button: three kinds, a group position, a leading icon.",
      "axes": {
        "kind": [
          "solid",
          "soft",
          "outline"
        ],
        "position": [
          "none",
          "first",
          "middle",
          "last"
        ]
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
            "gap": {
              "ref": "layout.spacing.control-gap"
            },
            "height": {
              "ref": "layout.sizes.control"
            },
            "boxSizing": "border-box",
            "position": "relative",
            "paddingInline": {
              "ref": "layout.spacing.control-x"
            },
            "borderRadius": {
              "ref": "borders.radius.control"
            },
            "borderWidth": {
              "ref": "borders.width.thin"
            },
            "borderStyle": "solid",
            "borderColor": "transparent",
            "background": {
              "ref": "colors.tone"
            },
            "color": {
              "ref": "colors.tone.on-fill"
            },
            "cursor": "pointer",
            "userSelect": "none",
            "whiteSpace": "nowrap",
            "textDecoration": "none",
            "transitionProperty": "background-color, color, box-shadow",
            "transitionDuration": {
              "ref": "animation.duration.fast"
            },
            "transitionTimingFunction": {
              "ref": "animation.easing"
            }
          },
          "when": [
            {
              "if": {
                "state": "hover"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.fill-hover"
                }
              }
            },
            {
              "if": {
                "state": "active"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.fill-pressed"
                }
              }
            },
            {
              "if": {
                "state": "focus-visible"
              },
              "css": {
                "outline": "none",
                "boxShadow": {
                  "ref": "effects.shadow.focus"
                },
                "zIndex": 1
              }
            },
            {
              "if": {
                "aria": "pressed"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.fill-pressed"
                }
              }
            },
            {
              "if": {
                "state": "off"
              },
              "css": {
                "opacity": {
                  "ref": "effects.opacity.disabled"
                },
                "cursor": "not-allowed",
                "background": {
                  "ref": "colors.tone"
                },
                "color": {
                  "ref": "colors.tone.on-fill"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "soft"
                }
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint"
                },
                "color": {
                  "ref": "colors.tone.text"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "soft"
                },
                "state": "hover"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint-hover"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "soft"
                },
                "state": "active"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint-pressed"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "soft"
                },
                "aria": "pressed"
              },
              "css": {
                "background": {
                  "ref": "colors.tone"
                },
                "color": {
                  "ref": "colors.tone.on-fill"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "soft"
                },
                "state": "off"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint"
                },
                "color": {
                  "ref": "colors.tone.text"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "outline"
                }
              },
              "css": {
                "background": "transparent",
                "borderColor": {
                  "ref": "colors.tone.line"
                },
                "color": {
                  "ref": "colors.tone.text"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "outline"
                },
                "state": "hover"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "outline"
                },
                "state": "active"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint-hover"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "outline"
                },
                "aria": "pressed"
              },
              "css": {
                "background": {
                  "ref": "colors.tone.tint-pressed"
                },
                "color": {
                  "ref": "colors.tone.text"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "kind": "outline"
                },
                "state": "off"
              },
              "css": {
                "background": "transparent",
                "color": {
                  "ref": "colors.tone.text"
                }
              }
            },
            {
              "if": {
                "axis": {
                  "position": "first"
                }
              },
              "css": {
                "borderStartEndRadius": 0,
                "borderEndEndRadius": 0
              }
            },
            {
              "if": {
                "axis": {
                  "position": "middle"
                }
              },
              "css": {
                "borderRadius": 0,
                "marginInlineStart": {
                  "join": [
                    "calc(-1 * ",
                    {
                      "ref": "borders.width.thin"
                    },
                    ")"
                  ]
                }
              }
            },
            {
              "if": {
                "axis": {
                  "position": "last"
                }
              },
              "css": {
                "borderStartStartRadius": 0,
                "borderEndStartRadius": 0,
                "marginInlineStart": {
                  "join": [
                    "calc(-1 * ",
                    {
                      "ref": "borders.width.thin"
                    },
                    ")"
                  ]
                }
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
        },
        "icon": {
          "element": "span",
          "css": {
            "display": "inline-flex",
            "flexShrink": 0,
            "width": "1em",
            "height": "1em",
            "transitionProperty": "transform",
            "transitionDuration": {
              "ref": "animation.duration.fast"
            },
            "transitionTimingFunction": {
              "ref": "animation.easing"
            }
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
    "elements": {
      "body": {
        "css": {
          "margin": 0,
          "fontFamily": {
            "ref": "typography.fontFamily"
          },
          "lineHeight": {
            "ref": "typography.lineHeight"
          },
          "color": {
            "ref": "colors.text"
          },
          "background": {
            "ref": "colors.surface"
          }
        }
      }
    }
  }
}
;
