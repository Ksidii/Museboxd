import { NextRequest, NextResponse } from "next/server";

interface DeezerArtist {
  id: number;
  name: string;
  picture_medium: string;
  picture_xl: string;
}

interface DeezerAlbum {
  id: number;
  title: string;
  cover_medium: string;
  cover_xl: string;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { next: { revalidate: 3600 } });
  if (!response.ok) return null;
  return response.json() as Promise<T>;
}

export async function GET(request: NextRequest) {
  const artistsParam = request.nextUrl.searchParams.get("artists") ?? "";
  const excludeParam = request.nextUrl.searchParams.get("exclude") ?? "";

  const seedArtists = artistsParam
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (seedArtists.length === 0) {
    return NextResponse.json({ artists: [], albums: [] });
  }

  const excludedIds = new Set(excludeParam.split(",").filter(Boolean));
  const seedNamesLower = new Set(seedArtists.map((name) => name.toLowerCase()));

  const artistSearchResults = await Promise.all(
    seedArtists.map((artistName) =>
      fetchJson<{ data: DeezerArtist[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistName)}&limit=1`
      )
    )
  );

  const seedArtistIds = artistSearchResults
    .map((res) => res?.data?.[0]?.id)
    .filter((id): id is number => Boolean(id));

  const relatedResponses = await Promise.all(
    seedArtistIds.map((artistId) =>
      fetchJson<{ data: DeezerArtist[] }>(
        `https://api.deezer.com/artist/${artistId}/related?limit=4`
      )
    )
  );

  const relatedArtistsMap = new Map<number, { id: string; name: string; picture: string }>();
  for (const res of relatedResponses) {
    for (const artist of res?.data ?? []) {
      if (seedNamesLower.has(artist.name.toLowerCase())) continue;
      if (!relatedArtistsMap.has(artist.id)) {
        relatedArtistsMap.set(artist.id, {
          id: artist.id.toString(),
          name: artist.name,
          picture: artist.picture_xl || artist.picture_medium,
        });
      }
    }
  }

  const recommendedArtists = Array.from(relatedArtistsMap.values()).slice(0, 6);
  const topRelatedForAlbums = recommendedArtists.slice(0, 4);

  const albumResponses = await Promise.all(
    topRelatedForAlbums.map(async (artist) => {
      const res = await fetchJson<{ data: DeezerAlbum[] }>(
        `https://api.deezer.com/artist/${artist.id}/albums?limit=2`
      );
      return (res?.data ?? []).map((album) => ({
        id: album.id.toString(),
        title: album.title,
        artist: artist.name,
        cover: album.cover_xl || album.cover_medium,
      }));
    })
  );

  const recommendedAlbums = albumResponses
    .flat()
    .filter((album) => !excludedIds.has(album.id))
    .slice(0, 6);

  return NextResponse.json({
    artists: recommendedArtists,
    albums: recommendedAlbums,
  });
}