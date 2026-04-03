export const DEFAULT_GRANT_FLAGS = {
  clipboardRead: false,
  clipboardWrite: false,
  systemKeyCombos: false,
}

export const API_RESIZE_PARAMS = {
  maxWidth: 1280,
  maxHeight: 720,
}

export function targetImageSize(width = 0, height = 0) {
  return { width, height }
}

export function buildComputerUseTools() {
  return [
    {
      name: 'request_access',
      description: 'Computer use is stubbed in local development mode.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: true,
      },
    },
  ]
}

export function bindSessionContext() {
  return async function dispatch() {
    return {
      content: [
        {
          type: 'text',
          text: 'computer-use stub: unavailable in this local environment',
        },
      ],
      isError: true,
    }
  }
}

export function createComputerUseMcpServer() {
  return {
    setRequestHandler() {
      return
    },
    async connect() {
      return
    },
  }
}
