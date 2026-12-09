import { describe, expect, it } from 'vitest'
import { normalizePayerPhone, resolvePayer, setPayerSchema, showPhone } from './payer'

describe('checkout payer', () => {
  it('normalises Bangladeshi mobile numbers and rejects the rest', () => {
    expect(normalizePayerPhone('+8801819999140')).toBe('01819999140')
    expect(normalizePayerPhone('01819-999140')).toBe('01819999140')
    expect(normalizePayerPhone('0181999914')).toBeNull()      // 10 digits
    expect(normalizePayerPhone('01219999140')).toBeNull()      // not a mobile prefix
    expect(showPhone('01819999140')).toBe('01819-999140')
  })

  it('same as booker takes the booking’s name and phone', () => {
    const v = setPayerSchema.parse({ same_as_booker: true })
    expect(resolvePayer(v, { customer_name: ' Rezbin ', customer_phone: '+8801819999140' }))
      .toEqual({ name: 'Rezbin', phone: '01819999140', isBooker: true })
  })

  it('someone else needs a name and a valid phone', () => {
    expect(setPayerSchema.safeParse({ name: 'K', phone: '01711234567' }).success).toBe(false)
    expect(setPayerSchema.safeParse({ name: 'Karim Ahmed', phone: '12345' }).success).toBe(false)
    const v = setPayerSchema.parse({ name: 'Karim Ahmed', phone: '01711 234567' })
    expect(resolvePayer(v, { customer_name: 'Rezbin', customer_phone: '01819999140' }))
      .toEqual({ name: 'Karim Ahmed', phone: '01711234567', isBooker: false })
  })
})
