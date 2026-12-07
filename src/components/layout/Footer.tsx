import Link from 'next/link';
import Image from 'next/image';
import { IconBrandGithub, IconHeart } from '@tabler/icons-react';
import { site_name, site_brand } from '../../../config.js';
import { DownloadButton } from './DownloadButton';

export function Footer() {
  return (
    <footer className="bg-black border-t border-white/5 mt-16">
      <div className="px-4 md:px-8 lg:px-12 py-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            {/* Left - Logo and Description */}
            <div className="flex flex-col items-center md:items-start gap-3">
              <Link href="/" className="flex items-center">
                <Image
                  src="/logo-wordmark.png"
                  alt={site_name}
                  width={240}
                  height={80}
                  className="h-14 w-auto object-contain"
                />
              </div>
                <span className="text-xl font-bold bg-gradient-to-r from-primary to-red-400 bg-clip-text text-transparent">
                  {site_name}
                </span>
              </Link>
              <p className="text-white/40 text-sm text-center md:text-left max-w-sm">
                Stream and discover the latest movies, popular TV shows, and trending web series online on {site_brand}.
              </p>
            </div>

            {/* Right - Credits and Links */}
            <div className="flex flex-col items-center md:items-end gap-3">
              <div className="flex items-center gap-1 text-sm text-white/50">
                <span>Create</span>
                <span className="text-red-500">📝</span>
                <span>by</span>
                <span className="text-white font-medium">Mukesh</span>
              </div>
              <DownloadButton />
            </div>
          </div>

          {/* Bottom - Powered by TMDB & Disclaimer */}
          <div className="flex flex-col items-center justify-center gap-3 pt-6 border-t border-white/5 text-center">
            <div className="flex items-center gap-3 text-white/30 text-xs">
              <span>Powered by</span>
              <a
                href="https://www.themoviedb.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/50 hover:text-white transition-colors"
              >
                <img
                  src="/tmdb.svg"
                  alt="The Movie Database"
                  className="h-3 md:h-4 w-auto"
                  draggable={false}
                />
              </a>
            </div>
            <p className="text-white/30 text-[11px] sm:text-xs leading-relaxed max-w-2xl">
              Disclaimer: This product uses the TMDB API but is not endorsed or certified by TMDB. {site_brand} does not host, upload, or store any content on its servers — we only aggregate publicly available metadata and third-party links.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
