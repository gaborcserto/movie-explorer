import { useState } from 'react';

import appleLogo from '../../assets/img/providers/apple.webp';
import disneyLogo from '../../assets/img/providers/disney.webp';
import netflixLogo from '../../assets/img/providers/netflix.webp';
import primeLogo from '../../assets/img/providers/prime.webp';
import rakutenLogo from '../../assets/img/providers/rakuten.webp';
import skyShowtimeLogo from '../../assets/img/providers/skyshowtime.webp';
import './providerImage.scss';

const localLogos: Record<number, string> = {
  8: netflixLogo,
  9: primeLogo,
  10: primeLogo,
  119: primeLogo,
  613: primeLogo,
  2100: primeLogo,
  35: rakutenLogo,
  337: disneyLogo,
  350: appleLogo,
  1773: skyShowtimeLogo,
};

export default function ProviderImage({
  provider,
}: {
  provider: { id: number; name: string; logoUrl?: string };
}) {
  const [broken, setBroken] = useState(false);
  const logoUrl = localLogos[provider.id] ?? provider.logoUrl;

  return logoUrl && !broken ? (
    <img
      className="provider-logo"
      src={logoUrl}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
    />
  ) : (
    provider.name
  );
}
