import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  const { pathname } = useLocation()
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Nothing at this address</h1>
      <p className="text-muted-foreground">
        <code className="font-mono">{pathname}</code> is not a page of ZeroFlag. A mission link has the form <code className="font-mono">/m/c01</code>.
      </p>
      <Button asChild>
        <Link to="/">All missions</Link>
      </Button>
    </div>
  )
}
