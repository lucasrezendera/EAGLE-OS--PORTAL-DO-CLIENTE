import { useState } from 'react';
import { Crown, MapPin, Users } from 'lucide-react';
import { formatNumberBR, formatPercent } from '../../../shared/formatters';
import type { AudienceDemographics } from '../integrations';

export interface AudienceProfileInfographicProps {
  audience: AudienceDemographics | null;
}

function FemaleAvatarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <circle cx="12" cy="7.5" r="3" fill="currentColor" />
      <path d="M7.5 19c.3-3 2-5 4.5-5s4.2 2 4.5 5H7.5Z" fill="currentColor" />
    </svg>
  );
}

function MaleAvatarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <circle cx="12" cy="7.5" r="3" fill="currentColor" />
      <path d="M6.8 19c.2-3.2 2.2-5.4 5.2-5.4s5 2.2 5.2 5.4H6.8Z" fill="currentColor" />
    </svg>
  );
}

export function AudienceProfileInfographic({ audience }: AudienceProfileInfographicProps) {
  const [geoMode, setGeoMode] = useState<'city' | 'country'>('city');

  if (!audience) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 flex flex-col justify-between min-h-[260px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>Gênero e faixa etária</span>
              </p>
              <h4 className="text-[16px] uppercase tracking-[0.04em] mt-1">
                <span className="font-bold text-ink-strong">Perfil do público</span>
              </h4>
            </div>
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-secondary/60">
              Aguardando sync
            </span>
          </div>

          <div className="flex flex-col items-center justify-center text-center py-8 gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-elevated border border-white/[0.07] inline-flex items-center justify-center text-ink-secondary">
              <Users className="w-4 h-4" />
            </span>
            <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink-secondary">
              Aguardando dados demográficos (100+ seguidores)
            </p>
          </div>
          <div className="border-t border-white/[0.05] pt-2.5 text-[9.5px] uppercase tracking-[0.14em] text-ink-secondary/50">
            Sincronize o Instagram em Contas conectadas
          </div>
        </div>

        <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 flex flex-col justify-between min-h-[260px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span>Top cidades por volume</span>
              </p>
              <h4 className="text-[16px] uppercase tracking-[0.04em] mt-1">
                <span className="font-bold text-ink-strong">Geografia</span>{' '}
                <span className="font-light text-ink-secondary">Audiência</span>
              </h4>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center text-center py-8 gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-elevated border border-white/[0.07] inline-flex items-center justify-center text-ink-secondary">
              <MapPin className="w-4 h-4" />
            </span>
            <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink-secondary">
              Sem dados geográficos no período
            </p>
          </div>
          <div className="border-t border-white/[0.05] pt-2.5 text-[9.5px] uppercase tracking-[0.14em] text-ink-secondary/50">
            Cidades e países sincronizados via Instagram
          </div>
        </div>
      </div>
    );
  }

  const gender = audience.gender;
  const femalePct = gender && gender.total > 0 ? Math.round((gender.female / gender.total) * 100) : 0;
  const malePct = gender && gender.total > 0 ? Math.round((gender.male / gender.total) * 100) : 0;
  const femaleDominant = (gender?.female ?? 0) >= (gender?.male ?? 0);
  const dominantGenderPct = Math.max(femalePct, malePct);

  const maxAgePercent = Math.max(...audience.ageGroups.map((a) => a.percent), 1);
  const dominantAge = audience.ageGroups.reduce(
    (best, curr) => (curr.value > (best?.value ?? -1) ? curr : best),
    audience.ageGroups[0],
  );

  const geoItems =
    geoMode === 'city'
      ? audience.topCities
      : audience.topCountries.length > 0
        ? audience.topCountries
        : audience.topCities;
  const first = geoItems[0];
  const second = geoItems[1];
  const third = geoItems[2];
  const restGeo = geoItems.slice(3, 6);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* CARD 1: PÚBLICO — Gênero (Avatares + Barra Dupla) & Faixa Etária (Cápsulas Verticais) */}
      <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-5">
        {/* Signature Editorial Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              <span>Gênero e faixa etária</span>
            </p>
            <h4 className="text-[17px] uppercase tracking-[0.04em] mt-1 leading-none">
              <span className="font-bold text-ink-strong">Perfil do público</span>
            </h4>
          </div>

          {gender && (
            <div className="text-right shrink-0">
              <p className="text-[22px] font-bold text-ink-strong tabular-nums leading-none">
                {dominantGenderPct}%
              </p>
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-accent mt-1">
                {femaleDominant ? 'Predomínio fem.' : 'Predomínio masc.'}
              </p>
            </div>
          )}
        </div>

        {/* Gender Split with Stylized Circular Avatar Badges + Dual Bar */}
        {gender && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-elevated border border-white/[0.08] text-ink-strong inline-flex items-center justify-center shrink-0">
                  <FemaleAvatarIcon />
                </span>
                <div>
                  <p className="text-[18px] font-bold text-ink-strong tabular-nums leading-none">
                    {femalePct}%
                  </p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-ink-secondary mt-0.5">
                    Mulheres · {formatNumberBR(gender.female)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-right">
                <div>
                  <p className="text-[18px] font-bold text-accent tabular-nums leading-none">
                    {malePct}%
                  </p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-ink-secondary mt-0.5">
                    Homens · {formatNumberBR(gender.male)}
                  </p>
                </div>
                <span className="w-9 h-9 rounded-full bg-accent/15 border border-accent/35 text-accent inline-flex items-center justify-center shrink-0">
                  <MaleAvatarIcon />
                </span>
              </div>
            </div>

            {/* Sleek Full-Width Dual Split Track */}
            <div className="h-2 rounded-full bg-canvas overflow-hidden flex gap-0.5">
              <div
                className="h-full rounded-l-full bg-ink-strong transition-all"
                style={{ width: `${Math.max(4, femalePct)}%` }}
              />
              <div
                className="h-full rounded-r-full bg-accent transition-all"
                style={{ width: `${Math.max(4, malePct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Vertical Capsule-in-Track Age Distribution */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary">
              Distribuição por idade
            </p>
            {dominantAge && (
              <span className="text-[10.5px] font-semibold text-accent tabular-nums">
                Predominante: {dominantAge.key} ({formatPercent(dominantAge.percent)})
              </span>
            )}
          </div>

          {audience.ageGroups.length > 0 ? (
            <div className="grid grid-cols-6 sm:grid-cols-7 gap-2 items-end">
              {audience.ageGroups.map((age) => {
                const isTop = dominantAge?.key === age.key;
                const fillPct = Math.max(12, Math.round((age.percent / maxAgePercent) * 100));
                return (
                  <div key={age.key} className="flex flex-col items-center gap-1.5 min-w-0">
                    <span
                      className={`text-[11px] font-bold tabular-nums leading-none ${
                        isTop ? 'text-accent' : 'text-ink-strong/80'
                      }`}
                    >
                      {Math.round(age.percent)}%
                    </span>
                    <div className="w-full h-24 rounded-xl bg-canvas border border-white/[0.06] p-1 flex items-end overflow-hidden">
                      <div
                        className={`w-full rounded-lg transition-all ${
                          isTop
                            ? 'bg-accent shadow-[0_0_16px_rgba(159,220,230,0.32)]'
                            : 'bg-elevated border border-white/[0.06]'
                        }`}
                        style={{ height: `${fillPct}%` }}
                        title={`${age.label}: ${formatNumberBR(age.value)} (${formatPercent(age.percent)})`}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-medium tabular-nums truncate ${
                        isTop ? 'text-accent font-semibold' : 'text-ink-secondary'
                      }`}
                    >
                      {age.key}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] uppercase tracking-[0.12em] text-ink-secondary/70 py-4 text-center">
              Sem dados de faixa etária
            </p>
          )}
        </div>
      </div>

      {/* CARD 2: GEOGRAFIA — Pódio Top 3 com Coroa + Toggle Cidade/País */}
      <div className="rounded-[24px] bg-surface border border-white/[0.07] p-5 sm:p-6 flex flex-col justify-between gap-5">
        {/* Signature Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-secondary inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              <span>Top {geoMode === 'city' ? 'cidades' : 'países'} por volume</span>
            </p>
            <h4 className="text-[17px] uppercase tracking-[0.04em] mt-1 leading-none">
              <span className="font-bold text-ink-strong">Geografia</span>
            </h4>
          </div>

          <div className="flex flex-col items-end gap-2">
            {first && (
              <div className="text-right">
                <p className="text-[22px] font-bold text-ink-strong tabular-nums leading-none">
                  {Math.round(first.percent)}%
                </p>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-accent mt-1 max-w-[160px] truncate">
                  Top {first.label}
                </p>
              </div>
            )}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-canvas border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setGeoMode('city')}
                className={`px-2.5 py-1 rounded-md text-[9.5px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                  geoMode === 'city'
                    ? 'bg-accent text-ink-on-accent'
                    : 'text-ink-secondary hover:text-ink-strong'
                }`}
              >
                Cidade
              </button>
              <button
                type="button"
                onClick={() => setGeoMode('country')}
                className={`px-2.5 py-1 rounded-md text-[9.5px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                  geoMode === 'country'
                    ? 'bg-accent text-ink-on-accent'
                    : 'text-ink-secondary hover:text-ink-strong'
                }`}
              >
                País
              </button>
            </div>
          </div>
        </div>

        {/* 3-Step Visual Podium (Rank 02 — Rank 01 Crown — Rank 03) */}
        {first ? (
          <div className="grid grid-cols-3 gap-3 items-end pt-2">
            {/* RANK 02 (Left) */}
            <div className="flex flex-col items-center gap-2 min-w-0">
              {second ? (
                <>
                  <div className="text-center space-y-0.5 min-w-0 w-full">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                      Rank 02
                    </p>
                    <p className="text-[11.5px] font-semibold text-ink-strong truncate px-1">
                      {second.label}
                    </p>
                    <p className="text-[10.5px] text-ink-secondary tabular-nums">
                      {formatPercent(second.percent)}
                    </p>
                  </div>
                  <div className="w-full h-16 rounded-t-2xl rounded-b-xl bg-elevated/80 border border-white/[0.07] flex items-center justify-center">
                    <span className="text-[14px] font-bold text-ink-secondary tabular-nums">02</span>
                  </div>
                </>
              ) : (
                <div className="w-full h-16 rounded-t-2xl rounded-b-xl bg-canvas/50 border border-white/[0.04]" />
              )}
            </div>

            {/* RANK 01 (Center Highlighted Podium with Crown) */}
            <div className="flex flex-col items-center gap-2 min-w-0">
              <div className="text-center space-y-0.5 min-w-0 w-full">
                <Crown className="w-4 h-4 text-accent mx-auto mb-0.5" />
                <p className="text-[12px] font-bold text-ink-strong uppercase truncate px-1">
                  {first.label}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-accent tabular-nums">
                  {formatPercent(first.percent)} do total
                </p>
              </div>
              <div className="w-full h-24 rounded-t-2xl rounded-b-xl bg-accent text-ink-on-accent shadow-[0_0_24px_rgba(159,220,230,0.22)] flex flex-col items-center justify-center gap-0.5">
                <span className="text-[22px] font-bold tabular-nums leading-none">01</span>
                <span className="text-[9.5px] font-semibold opacity-75 tabular-nums">
                  {formatNumberBR(first.value)}
                </span>
              </div>
            </div>

            {/* RANK 03 (Right) */}
            <div className="flex flex-col items-center gap-2 min-w-0">
              {third ? (
                <>
                  <div className="text-center space-y-0.5 min-w-0 w-full">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                      Rank 03
                    </p>
                    <p className="text-[11.5px] font-semibold text-ink-strong truncate px-1">
                      {third.label}
                    </p>
                    <p className="text-[10.5px] text-ink-secondary tabular-nums">
                      {formatPercent(third.percent)}
                    </p>
                  </div>
                  <div className="w-full h-12 rounded-t-2xl rounded-b-xl bg-elevated/60 border border-white/[0.06] flex items-center justify-center">
                    <span className="text-[13px] font-bold text-ink-secondary tabular-nums">03</span>
                  </div>
                </>
              ) : (
                <div className="w-full h-12 rounded-t-2xl rounded-b-xl bg-canvas/50 border border-white/[0.04]" />
              )}
            </div>
          </div>
        ) : (
          <p className="text-[11px] uppercase tracking-[0.12em] text-ink-secondary/70 py-8 text-center">
            Sem dados geográficos
          </p>
        )}

        {/* Secondary Cities + Country Chips Footer */}
        <div className="pt-3 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-ink-secondary">
          <div className="flex flex-wrap items-center gap-1.5">
            {restGeo.map((item, idx) => (
              <span
                key={item.key}
                className="px-2 py-0.5 rounded-md bg-canvas border border-white/[0.06] tabular-nums"
              >
                0{idx + 4} {item.label} · {Math.round(item.percent)}%
              </span>
            ))}
          </div>
          {audience.topCountries.length > 0 && (
            <div className="flex items-center gap-1.5">
              {audience.topCountries.slice(0, 3).map((country) => (
                <span
                  key={country.key}
                  className="px-2 py-0.5 rounded-md bg-elevated border border-white/[0.07] font-semibold text-ink-primary tabular-nums"
                >
                  {country.label} {Math.round(country.percent)}%
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
