'use client'

import { useEffect, useState } from 'react'
import { Receipt } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'

import { createClient } from '@/lib/supabase/client'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  EGP_PER_USD,
  SERVICE_FREE_TIER,
  currentBillingMonthStartUtc,
  estimateServiceCost,
} from '@/lib/whatsapp/usage-cost'
import { Skeleton } from './skeleton'

interface Counts {
  service: number
  templates: number
}

// Outbound messages Meta actually delivered this billing month. Meta
// bills per *delivered* message, so sending/failed rows don't count.
async function loadCounts(): Promise<Counts> {
  const supabase = createClient()
  const since = currentBillingMonthStartUtc().toISOString()
  const outbound = () =>
    supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .neq('sender_type', 'customer')
      .in('status', ['delivered', 'read'])
      .gte('created_at', since)

  const [service, templates] = await Promise.all([
    outbound().neq('content_type', 'template'),
    outbound().eq('content_type', 'template'),
  ])
  if (service.error) throw service.error
  if (templates.error) throw templates.error
  return { service: service.count ?? 0, templates: templates.count ?? 0 }
}

export function WhatsAppUsageCard() {
  const t = useTranslations('Dashboard.overview.usage')
  const format = useFormatter()
  const [counts, setCounts] = useState<Counts | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadCounts()
      .then((c) => !cancelled && setCounts(c))
      .catch((err) => {
        console.error('Failed to load WhatsApp usage:', err)
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const cost = counts ? estimateServiceCost(counts.service) : null
  const usedPct = cost ? Math.min(100, (cost.serviceDelivered / SERVICE_FREE_TIER) * 100) : 0
  const usd = (n: number) => format.number(n, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
  const egp = (n: number) => format.number(n, { style: 'currency', currency: 'EGP', maximumFractionDigits: 0 })

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
        <CardAction>
          <Receipt className="h-4 w-4 text-muted-foreground" />
        </CardAction>
      </CardHeader>
      <CardContent>
        {failed ? (
          <p className="text-sm text-muted-foreground">{t('loadFailed')}</p>
        ) : !cost || !counts ? (
          <Skeleton className="h-28 w-full" />
        ) : (
          <div className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-muted-foreground">{t('serviceSent')}</span>
                <span className="text-sm font-semibold tabular-nums">
                  {t('ofFree', { used: cost.serviceDelivered, free: SERVICE_FREE_TIER })}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={
                    usedPct >= 100 ? 'h-full bg-destructive' : usedPct >= 80 ? 'h-full bg-amber-500' : 'h-full bg-primary'
                  }
                  style={{ width: `${usedPct}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('freeRemaining', { count: cost.freeRemaining })}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-muted/50 p-3">
                <dt className="text-xs text-muted-foreground">{t('costUsd')}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{usd(cost.costUsd)}</dd>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <dt className="text-xs text-muted-foreground">{t('costEgp', { rate: EGP_PER_USD })}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{egp(cost.costEgp)}</dd>
              </div>
            </dl>

            <p className="text-xs text-muted-foreground">
              {t('billable', { count: cost.billableService })}
              {' · '}
              {t('templates', { count: counts.templates })}
            </p>
            <p className="text-xs text-muted-foreground">{t('note')}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
