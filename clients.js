$('pay').insertAdjacentHTML('beforebegin', '<select id="client"></select><input id="paid" type="number" min="0" step="1" placeholder="Avance payée (0 si rien)" hidden>')
$('pos').insertAdjacentHTML('afterend', `<div id="debts" hidden>
<section><h2>Nouveau client</h2><input id="cName" placeholder="Nom"><input id="cPhone" type="tel" placeholder="Téléphone"><button id="cAdd">Ajouter</button></section>
<section><h2>Crédits à encaisser</h2><h2 id="debtTotal"></h2><select id="dMethod"><option value="cash">Espèces</option><option value="tmoney">TMoney</option><option value="flooz">Flooz</option><option value="transfer">Virement</option></select><div id="debtList"></div></section></div>`)
const tabDebts = document.createElement('button')
tabDebts.textContent = 'Clients'
document.querySelector('nav').append(tabDebts)
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text })

async function loadClients() {
  const org = $('orgs').value
  const [clients, sales] = await Promise.all([
    run(db.from('customers').select('id,name,phone').eq('organization_id', org).order('name')),
    run(db.from('sales').select('id,number,total,created_at,customer_id,payments(amount)').eq('organization_id', org).eq('status', 'completed').not('customer_id', 'is', null))
  ])
  if (org !== $('orgs').value) return
  const chosen = $('client').value
  $('client').replaceChildren(new Option('Vente au comptant', ''), ...clients.map(c => new Option('Crédit : ' + c.name, c.id)))
  if (clients.some(c => c.id === chosen)) $('client').value = chosen
  $('paid').hidden = !$('client').value
  let all = 0
  const boxes = []
  for (const c of clients) {
    const open = sales.filter(s => s.customer_id === c.id)
      .map(s => ({ ...s, due: Number(s.total) - s.payments.reduce((t, p) => t + Number(p.amount), 0) }))
      .filter(s => s.due > 0)
    const due = open.reduce((t, s) => t + s.due, 0)
    all += due
    const box = document.createElement('details')
    box.append(el('summary', c.name + ' — ' + (due ? 'doit ' + num(due) + ' F' : 'à jour')))
    if (c.phone) box.append(el('p', c.phone))
    for (const s of open) {
      const input = Object.assign(document.createElement('input'), { type: 'number', min: 1, placeholder: 'Montant reçu' })
      const button = el('button', 'Encaisser')
      const id = crypto.randomUUID()
      button.onclick = async () => {
        if (!(Number(input.value) > 0)) return say('Indiquez le montant reçu.')
        button.disabled = true
        try {
          await run(db.rpc('pay_debt', { p_id: id, p_sale: s.id, p_amount: input.value, p_method: $('dMethod').value }))
          await loadClients(); say('Paiement enregistré.')
        } catch (e) { say('Erreur : ' + e.message); button.disabled = false }
      }
      box.append(el('p', new Date(s.created_at).toLocaleDateString('fr-FR') + ' — ' + s.number + ' — reste ' + num(s.due) + ' F'), input, button)
    }
    boxes.push(box)
  }
  $('debtList').replaceChildren(...boxes)
  $('debtTotal').textContent = 'Total dû : ' + num(all) + ' F'
}
tabDebts.onclick = () => {
  for (const id of ['home', 'stock', 'pos']) $(id).hidden = true
  $('debts').hidden = false; say('')
  loadClients().catch(e => say(e.message))
}
for (const b of [...document.querySelectorAll('[data-tab]'), tabPos]) b.addEventListener('click', () => $('debts').hidden = true)
$('orgs').addEventListener('change', () => { $('client').value = ''; if (!$('debts').hidden) loadClients().catch(e => say(e.message)) })
$('cAdd').onclick = async () => {
  const name = $('cName').value.trim()
  if (!name) return say('Indiquez le nom du client.')
  $('cAdd').disabled = true
  try {
    await run(db.from('customers').insert({ organization_id: $('orgs').value, name, phone: $('cPhone').value.trim() }))
    $('cName').value = $('cPhone').value = ''
    await loadClients(); say('Client ajouté.')
  } catch (e) { say('Erreur : ' + e.message) }
  $('cAdd').disabled = false
}
$('client').onchange = () => { $('paid').hidden = !$('client').value; $('paid').value = ''; saleId = crypto.randomUUID() }
$('paid').oninput = () => saleId = crypto.randomUUID()
const cashSale = $('pay').onclick
$('pay').onclick = async () => {
  if (!$('client').value) return cashSale()
  if (!cart.length) return say('Le panier est vide.')
  if ($('paid').value === '') return say('Indiquez l’avance payée (0 si rien).')
  $('pay').disabled = true
  try {
    const number = await run(db.rpc('create_credit_sale', { p_id: saleId, p_org: $('orgs').value, p_method: $('method').value, p_customer: $('client').value, p_paid: $('paid').value, p_items: cart.map(l => ({ product_id: l.id, quantity: l.qty })) }))
    cart = []; saleId = crypto.randomUUID(); $('client').value = ''; $('paid').value = ''
    await openPos()
    say('Vente à crédit enregistrée : ' + number)
  } catch (e) { say('Erreur : ' + e.message) }
  $('pay').disabled = false
}
const beforeClients = openPos
openPos = async function () { await beforeClients(); await loadClients() }
