const form = document.getElementById('check')
form.addEventListener('submit', (event) => {
  event.preventDefault()
  location.href = `${form.getAttribute('action')}#${encodeURI(document.getElementById('repo').value.trim())}`
})
