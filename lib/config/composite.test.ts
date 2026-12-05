import { describe, expect, it } from 'vitest'
import { compositeBreakdown, compositeIncludes, includedPersons, requiredRoomNumbers } from './rooms'

describe('the Pool-Side Main Villa', () => {
  it('is nine rooms for 18 guests', () => {
    expect(requiredRoomNumbers('pool_villa', 1)).toBe(9)
    expect(includedPersons('pool_villa')).toBe(18)
    expect(includedPersons('villa_2br')).toBe(4)
  })

  it('says what it includes — counts for guests, numbers for staff', () => {
    expect(compositeIncludes('pool_villa'))
      .toBe('1 Super Premium, 1 Premium, 1 Premium Deluxe, 2 Deluxe, 2 Superior Deluxe, 2 Eco Deluxe')
    expect(compositeIncludes('pool_villa', { numbers: true }))
      .toBe('101 Super Premium, 102 Premium, 108 Premium Deluxe, 202 & 205 Deluxe, 203 & 206 Superior Deluxe, 204 & 207 Eco Deluxe')
    expect(compositeIncludes('villa_2br', { numbers: true })).toBe('301 & 302 Deluxe')
    expect(compositeIncludes('deluxe')).toBeNull()
  })

  it('breaks down into each room at the package rate, adding up to the rooms bought separately', () => {
    const night = { cottage: 12500, eco_deluxe: 13500, deluxe: 14500, premium_deluxe: 15500, premium: 17000, super_premium: 19000, superior_deluxe: 14500 }
    const bd = compositeBreakdown('pool_villa', night)!
    expect(bd.rooms).toHaveLength(9)
    expect(bd.rooms[0]).toEqual({ room_number: '101', room_type: 'super_premium', price: 19000 })
    expect(bd.sum).toBe(136500)
    expect(compositeBreakdown('cottage', night)).toBeNull()
  })
})
