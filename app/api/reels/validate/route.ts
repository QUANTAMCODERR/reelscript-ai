import { NextResponse } from "next/server";

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid JSON request.",
      },
      { status: 400 }
    );
  }

  try {
    if (
      typeof body !== "object" ||
      body === null ||
      !("url" in body) ||
      typeof body.url !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Instagram Reel URL is required.",
        },
        { status: 400 }
      );
    }

    const inputUrl = body.url.trim();

    if (!inputUrl || inputUrl.length > 2048) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid URL length.",
        },
        { status: 400 }
      );
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(inputUrl);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid URL format.",
        },
        { status: 400 }
      );
    }

    const allowedHosts = [
      "instagram.com",
      "www.instagram.com",
    ];

    if (
      parsedUrl.protocol !== "https:" ||
      !allowedHosts.includes(parsedUrl.hostname) ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.port
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Only HTTPS Instagram Reel URLs are supported.",
        },
        { status: 400 }
      );
    }

    const match = parsedUrl.pathname.match(
      /^\/reels?\/([A-Za-z0-9_-]+)\/?$/
    );

    if (!match) {
      return NextResponse.json(
        {
          success: false,
          error: "Please provide a valid Instagram Reel URL.",
        },
        { status: 400 }
      );
    }

    const shortcode = match[1];

    const cleanUrl =
      `https://www.instagram.com/reel/${shortcode}/`;

    return NextResponse.json(
      {
        success: true,
        message: "Instagram Reel URL format is valid.",
        data: {
          shortcode,
          url: cleanUrl,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Reel validation error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Internal server error.",
      },
      { status: 500 }
    );
  }
}