let cart = [], saleId = crypto.randomUUID()
$('stock').insertAdjacentHTML('afterend', `<div id="pos" hidden>
<section><h2>Caisse</h2><p id="today"></p>
<select id="posProduct"></select>
<input id="posQty" type="number" min="0.001" step="any" placeholder="Quantité">
<button id="posAdd">Ajouter au panier</button></section>
<section><h2>Panier</h2><div id="cart"></div><h2 id="total"></h2>
<select id="method"><option value="cash">Espèces</option><option value="tmoney">TMoney</option><option value="flooz">Flooz</option><option value="transfer">Virement</option></select>
<button id="pay">Encaisser</button></section></div>`)
const tabPos = document.createElement('button')
tabPos.textContent = 'Caisse'
document.querySelector('nav').append(tabPos)

function drawCart() {
  $('cart').replaceChildren(...cart.map((l, i) => {
    const b = document.createElement('button')
    b.textContent = l.name + ' × ' + num(l.qty) + ' = ' + num(l.qty * l.price) + ' F  ✕ retirer'
    b.onclick = () => { cart.splice(i, 1); saleId = crypto.randomUUID(); drawCart() }
    return b
  }))
  $('total').textContent = 'Total : ' + num(cart.reduce((s, l) => s + l.qty * l.price, 0)) + ' F'
}
async function openPos() {
  await loadStock()
  $('posProduct').replaceChildren(...products.map(p => new Option(p.name + ' (stock ' + num(p.qty) + ')', p.id)))
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const sales = await run(db.from('sales').select('total').eq('organization_id', $('orgs').value).eq('status', 'completed').gte('created_at', start.toISOString()))
  $('today').textContent = 'Ventes du jour : ' + num(sales.reduce((s, v) => s + Number(v.total), 0)) + ' F (' + sales.length + ')'
  drawCart()
}
tabPos.onclick = () => {
  $('home').hidden = true; $('stock').hidden = true; $('pos').hidden = false
  say(''); openPos().catch(e => say(e.message))
}
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => $('pos').hidden = true))
$('orgs').addEventListener('change', () => { cart = []; drawCart(); if (!$('pos').hidden) openPos().catch(e => say(e.message)) })
$('posAdd').onclick = () => {
  const p = products.find(p => p.id === $('posProduct').value)
  const qty = Number($('posQty').value)
  if (!p || !(qty > 0)) return say('Choisissez un produit et une quantité.')
  const line = cart.find(l => l.id === p.id)
  if ((line ? line.qty : 0) + qty > p.qty) return say('Stock insuffisant.')
  if (line) line.qty += qty
  else cart.push({ id: p.id, name: p.name, price: Number(p.sale_price), qty })
  saleId = crypto.randomUUID(); $('posQty').value = ''; say(''); drawCart()
}
$('pay').onclick = async () => {
  if (!cart.length) return say('Le panier est vide.')
  $('pay').disabled = $('posAdd').disabled = true
  try {
    const number = await run(db.rpc('create_sale', { p_id: saleId, p_org: $('orgs').value, p_method: $('method').value, p_items: cart.map(l => ({ product_id: l.id, quantity: l.qty })) }))
    cart = []; saleId = crypto.randomUUID()
    await openPos()
    say('Vente enregistrée : ' + number)
  } catch (e) { say('Erreur : ' + e.message) }
  $('pay').disabled = $('posAdd').disabled = false
}
