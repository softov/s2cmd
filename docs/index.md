---
layout: home

hero:
  name: s2cmd
  text: Write the commands in a file.
  tagline: Get a command line, an HTTP API and MCP tools from one YAML or JSON document. Nobody writes a handler, and nobody implements a surface.
  image:
    src: /logo.svg
    alt: s2cmd
  actions:
    - theme: brand
      text: Get started
      link: /start/GET-STARTED
    - theme: alt
      text: All documents
      link: /README
    - theme: alt
      text: GitHub
      link: https://github.com/softov/s2cmd

features:
  - title: A command line
    details: Parsing, coercion, validation, --help, completion and --json, from the input schema each command declares.
    link: /use/CLI
  - title: An HTTP API
    details: The commands that declare a route answer on a port, held to the same schema as the terminal.
    link: /use/HTTP
  - title: MCP tools
    details: The commands that say so become tools for an agent, served over stdio. A shell step never becomes one by accident.
    link: /use/MCP
  - title: OpenAPI as commands
    details: Import an OpenAPI 3.0 or 3.1 specification, choose which operations are tools, and authenticate with Basic, Bearer or a cookie login.
    link: /write/OPENAPI
---
