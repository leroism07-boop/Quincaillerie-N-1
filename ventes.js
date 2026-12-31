$('pos').insertAdjacentHTML('beforeend', '<section><h2>Dernières ventes</h2><div id="sales"></div></section>')
const pay = { cash: 'Espèces', tmoney: 'TMoney', flooz: 'Flooz', transfer: 'Virement' }

async function drawSales() {
  const org = $('orgs').value
  const mine = orgs.find(o => o.organization_id === org)
  const rows = await run(db.from('sales').select('id,number,total,status,created_at,sale_items(quantity,unit_price,products(name)),payments(method)').eq('organization_id', org).order('created_at', { ascending: false }).limit(20))
  if (org !== $('orgs').value) return
  $('sales').replaceChildren(...rows.map(s => {
    const off = s.status === 'cancelled'
    const date = new Date(s.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
    const box = document.createElement('details')
    const title = document.createElement('summary')
    title.textContent = date + ' — ' + num(s.total) + ' F' + (off ? ' (annulée)' : '')
    const text = [mine.organizations.name, 'Reçu ' + s.number, date,
      ...s.sale_items.map(i => i.products.name + ' : ' + num(i.quantity) + ' × ' + num(i.unit_price) + ' F'),
      'TOTAL : ' + num(s.total) + ' F',
      'Paiement : ' + s.payments.map(p => pay[p.method]).join(', '), 'Merci !'].join('\n')
    const body = document.createElement('p')
    body.style.whiteSpace = 'pre-line'
    body.textContent = text
    box.append(title, body)
    if (!off) {
      const share = document.createElement('a')
      share.textContent = 'Envoyer le reçu par WhatsApp'
      share.href = 'https://wa.me/?text=' + encodeURIComponent(text)
      share.target = '_blank'
      share.style.color = 'var(--blue)'
      box.append(share)
      if (mine.roles.code !== 'CASHIER') {
        const b = document.createElement('button')
        b.textContent = 'Annuler cette vente'
        b.style.background = '#c62828'
        b.onclick = async () => {
          if (!confirm('Annuler la vente ' + s.number + ' ? Le stock sera remis.')) return
          b.disabled = true
          try {
            await run(db.rpc('cancel_sale', { p_sale: s.id }))
            await openPos()
            say('Vente annulée.')
          } catch (e) { say('Erreur : ' + e.message); b.disabled = false }
        }
        box.append(b)
      }
    }
    return box
  }))
  if (!rows.length) $('sales').textContent = 'Aucune vente.'
}
const basePos = openPos
openPos = async function () { await basePos(); await drawSales() }
