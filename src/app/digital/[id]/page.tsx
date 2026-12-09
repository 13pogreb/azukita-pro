import { Suspense } from 'react'
import JsonLd from '@/components/JsonLd'
import PkProductClient from '@/components/catalog/PkProductClient'
import { getPublicPkProduct } from '@/lib/server/publicData'
import type { PkProduct } from '@/lib/prokonkurs'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'
import { BUSINESS } from '@/lib/business'
import { digitalPrice } from '@/lib/digitalShop'
import { digitalCheckoutReady } from '@/lib/server/digital'

type Props = { params: Promise<{ id: string }> }

async function ProKonkursDetailContent({ params }: Props) {
  const { id } = await params
  const product = await getPublicPkProduct(id, 'konkurs')

  const schemas = product
    ? [
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.title,
          description: truncate(product.short_description || product.description, 300) || product.title,
          url: `${SITE_URL}/digital/${id}`,
          sku: id,
          image: [product.preview_image_url || `${SITE_URL}/opengraph-image`, ...(product.gallery_urls || [])],
          category: product.category,
          brand: { '@type': 'Brand', name: product.brand || SITE_NAME },
          offers: {
            '@type': 'Offer',
            price: digitalPrice(product.price).total.toFixed(2),
            priceCurrency: 'EUR',
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price: digitalPrice(product.price).total.toFixed(2),
              priceCurrency: 'EUR',
              valueAddedTaxIncluded: true,
            },
            itemCondition: 'https://schema.org/NewCondition',
            availability: product.is_active ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: `${SITE_URL}/digital/${id}`,
            seller: { '@type': 'Organization', name: BUSINESS.legalName || SITE_NAME },
            shippingDetails: {
              '@type': 'OfferShippingDetails',
              shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'EUR' },
              shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'ES' },
              deliveryTime: {
                '@type': 'ShippingDeliveryTime',
                handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
                transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' },
              },
            },
            hasMerchantReturnPolicy: {
              '@type': 'MerchantReturnPolicy',
              applicableCountry: 'ES',
              returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
              merchantReturnDays: 14,
              returnFees: 'https://schema.org/FreeReturn',
              merchantReturnLink: `${SITE_URL}/info/refund`,
            },
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: 'AZUKITA Digital', item: `${SITE_URL}/digital` },
            { '@type': 'ListItem', position: 3, name: product.title, item: `${SITE_URL}/digital/${id}` },
          ],
        },
      ]
    : null

  return (
    <>
      {schemas && <JsonLd data={schemas} />}
      <PkProductClient
        kind="konkurs"
        id={id}
        initialProduct={product ? (product as PkProduct) : null}
        initialSellerName={product?.seller_name || ''}
        checkoutReady={digitalCheckoutReady()}
      />
    </>
  )
}

export default function ProKonkursProductPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <ProKonkursDetailContent params={params} />
    </Suspense>
  )
}
