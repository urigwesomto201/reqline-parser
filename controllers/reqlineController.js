const axios = require('axios');

// Helper: Safe JSON parser
function parseJsonSafe(str) {
  try {
    return [JSON.parse(str), null];
  } catch (err) {
    return [null, 'Invalid JSON'];
  }
}

// Parser: Converts reqline string to structured object
function parseReqline(reqline) {
  const result = {
    method: '',
    url: '',
    headers: {},
    query: {},
    body: {}
  };

  if (!reqline.includes('|')) {
    throw new Error('Invalid spacing around pipe delimiter');
  }

  const parts = reqline.split('|').map(part => part.trim());

  if (parts.length < 2) {
    throw new Error('Missing required HTTP and URL sections');
  }

  const firstPart = parts[0];
  const secondPart = parts[1];

  if (!firstPart.startsWith('HTTP ')) {
    throw new Error('Missing required HTTP keyword');
  }
  if (!secondPart.startsWith('URL ')) {
    throw new Error('Missing required URL keyword');
  }

  const methodPart = firstPart.split(' ');
  if (methodPart.length !== 2) {
    throw new Error('Missing space after keyword');
  }

  const method = methodPart[1];
  if (method !== 'GET' && method !== 'POST') {
    throw new Error('Invalid HTTP method. Only GET and POST are supported');
  }
  result.method = method;

  const urlPart = secondPart.split(' ');
  if (urlPart.length !== 2) {
    throw new Error('Missing space after keyword');
  }

  result.url = urlPart[1];

  for (let i = 2; i < parts.length; i++) {
    const part = parts[i];
    const spaceIndex = part.indexOf(' ');
    if (spaceIndex === -1) {
      throw new Error('Missing space after keyword');
    }

    const keyword = part.substring(0, spaceIndex);
    const value = part.substring(spaceIndex + 1);

    if (keyword !== keyword.toUpperCase()) {
      throw new Error('Keywords must be uppercase');
    }

    if (keyword === 'HEADERS') {
      const [parsed, err] = parseJsonSafe(value);
      if (err) throw new Error('Invalid JSON format in HEADERS section');
      result.headers = parsed;
    } else if (keyword === 'QUERY') {
      const [parsed, err] = parseJsonSafe(value);
      if (err) throw new Error('Invalid JSON format in QUERY section');
      result.query = parsed;
    } else if (keyword === 'BODY') {
      const [parsed, err] = parseJsonSafe(value);
      if (err) throw new Error('Invalid JSON format in BODY section');
      result.body = parsed;
    } else {
      throw new Error('Unknown keyword: ' + keyword);
    }
  }

  return result;
}


const handleReqline = async (req, res) => {
  try {
    const { reqline } = req.body;
    if (!reqline) {
      return res.status(400).json({ error: true, message: "Missing reqline field" });
    }

    const parts = reqline.split(" | ").map(part => part.trim());

    const sections = {};
    for (let part of parts) {
      const [key, ...rest] = part.split(" ");
      if (!key || rest.length === 0) {
        return res.status(400).json({ error: true, message: "Missing space after keyword" });
      }
      const value = rest.join(" ");
      if (sections[key]) {
        return res.status(400).json({ error: true, message: `Duplicate keyword: ${key}` });
      }
      sections[key] = value;
    }

    if (!sections.HTTP) return res.status(400).json({ error: true, message: "Missing required HTTP keyword" });
    if (!sections.URL) return res.status(400).json({ error: true, message: "Missing required URL keyword" });

    const method = sections.HTTP.trim().toUpperCase();
    if (!["GET", "POST"].includes(method)) {
      return res.status(400).json({ error: true, message: "Invalid HTTP method. Only GET and POST are supported" });
    }

    const url = sections.URL.trim();

    let headers = {};
    let query = {};
    let body = {};

    if (sections.HEADERS) {
      try {
        headers = JSON.parse(sections.HEADERS);
      } catch {
        return res.status(400).json({ error: true, message: "Invalid JSON in HEADERS" });
      }
    }

    if (sections.QUERY) {
      try {
        query = JSON.parse(sections.QUERY);
      } catch {
        return res.status(400).json({ error: true, message: "Invalid JSON in QUERY" });
      }
    }

    if (sections.BODY) {
      try {
        body = JSON.parse(sections.BODY);
      } catch {
        return res.status(400).json({ error: true, message: "Invalid JSON in BODY" });
      }
    }

    const queryString = new URLSearchParams(query).toString();
    const full_url = queryString ? `${url}?${queryString}` : url;

    const start = Date.now();
    const response = await axios({
      method,
      url: full_url,
      headers,
      data: body
    });
    const end = Date.now();

    return res.status(200).json({
      request: { query, body, headers, full_url },
      response: {
        http_status: response.status,
        duration: end - start,
        request_start_timestamp: start,
        request_stop_timestamp: end,
        response_data: response.data
      }
    });

  } catch (err) {
    return res.status(400).json({ error: true, message: err.message });
  }
};

module.exports = { handleReqline };