import { NextRequest, NextResponse } from 'next/server';

const API_KEY = '...';   // hard-coded; see note below
const BASE_URL = process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3';

export async function GET(request: NextRequest) {
  // ...your existing code, unchanged...
}

export const runtime = 'edge';   // ← the only added line
